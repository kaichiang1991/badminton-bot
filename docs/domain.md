# Domain 設計

bot 的業務需求、bounded context 切分，以及各 context 的 domain model。
分層規則見 `AGENTS.md`；基礎設施與部署見 `docs/project-context.md`。

## 1. 需求

1. **篩選群組對話並自動回覆**：群組訊息進來後，判斷是指令、命中自動回覆規則，還是一般聊天（忽略）。規則**寫死在程式**，改規則要重新部署。
2. **記錄每週打球的人**：群組成員用訊息報名；不在群組的人（臨打、朋友）由成員代報。**一週一場、不設人數上限**。
3. 用 DDD 分層實作。

暫不做：費用分攤（之後可能新增 `billing` context）、人數上限 / 候補。

## 2. 通用語言（Ubiquitous Language）

| 詞 | 意思 | 程式裡 |
|---|---|---|
| 球員 | 打球的人，範圍限定在一個群組 | `Player` |
| 成員 | 有 LINE 帳號、在群組裡的球員 | `Player.type === 'member'` |
| 臨打 / 代報對象 | 不在群組、由別人代為報名的球員 | `Player.type === 'guest'` |
| 場次 | 某群組某一週的打球（一週一場） | `Session` |
| 週 | ISO 週，台北時間、週一開始，例如 `2026-W48` | `WeekOf` |
| 報名 / 取消 | 球員加入 / 退出本週場次 | `Session.register()` / `cancel()` |
| 代報者 | 發出報名訊息的人 | `Attendance.registeredBy` |
| 名單 | 本週報名中的球員，依報名時間排序 | `Session.roster()` |
| 指令 | 會觸發動作的訊息（`+1`、`-1`、`名單`） | `Command` |
| 自動回覆規則 | 條件 + 回覆文字，寫死在程式 | `ReplyRule` |

## 3. Context Map

```
               LINE Platform
                    │ webhook
          ┌─────────▼──────────┐
          │  line (ACL / 入口)   │  驗簽、去重、LINE 事件 → 內部訊息、reply client
          └──┬──────┬───────┬──┘
             │      │       ▲ reply
     join/leave  文字訊息    │
             │      │       │
     ┌───────▼┐  ┌──▼───────┴─────┐
     │ group  │  │ conversation   │  指令？規則？忽略？
     └────────┘  └──┬─────────────┘
                    │ Command
             ┌──────▼──────────┐
             │ attendance      │  Player、Session
             └─────────────────┘
```

| Context | 職責 | 存資料 | 狀態 |
|---|---|---|---|
| `line` | Anti-Corruption Layer：驗簽、`webhookEventId` 去重、把 LINE JSON 轉成內部訊息、reply / push。**不放業務邏輯** | 去重紀錄 | 未實作 |
| `group` | bot 進出群組 | 是 | 已完成 |
| `conversation` | 篩選訊息 | 否 | domain 完成 |
| `attendance` | 球員、每週場次、報名 | 是 | domain + in-memory repository 完成 |

**context 之間的規則**
- 跨 context 只傳 ID（字串）和 DTO，不引用其他 context 的聚合或值物件。所以 `attendance` 的 `groupId` 是 `string`，不是 `group` 的 `GroupId`。
- 協調者是 `line/application` 的 `HandleIncomingMessageUseCase`，它是唯一知道其他 context 的地方；`conversation` 和 `attendance` 彼此不認識。

## 4. `conversation`

沒有狀態也沒有 repository，全部在 domain 層。

| 類型 | 名稱 | 說明 |
|---|---|---|
| Value Object | `Matcher` | `keyword`（包含）/ `exact`（完全相等）/ `regex` |
| Value Object | `ReplyRule` | `Matcher` + 回覆文字 |
| 常數 | `REPLY_RULES` | 寫死的規則清單，由上往下比對，第一條命中的生效 |
| Type | `Command` | `register{guestName?}` / `cancel{guestName?}` / `show-roster` |
| Type | `Classification` | `command` / `reply` / `ignored` |
| Domain Service | `MessageClassifier` | `classify(text)`，順序：指令 → 規則 → 忽略 |

**指令格式**（半形、全形的 `+` / `-` 都接受）

| 訊息 | 意思 |
|---|---|
| `+1` | 自己報名本週 |
| `+1 小明` | 幫小明報名（數字和名字之間要有空白） |
| `-1` / `-1 小明` | 取消 |
| `名單` | 列出本週名單 |

## 5. `attendance`

```
attendance (bounded context)
├── Player   (aggregate root)
└── Session  (aggregate root)
     ├── Attendance (entity，只能透過 Session 修改)
     └── SessionId = groupId + WeekOf (value object)
```

### Player（聚合根）
- 欄位：`id: PlayerId`、`groupId`、`displayName`、`lineUserId | null`
- `type` 由 `lineUserId` 推導：有值就是 `member`，`null` 就是 `guest`
- 工廠方法：`createMember()`、`createGuest()`；還原用 `restore()`
- 行為：`rename()`、`linkLineAccount()`（guest 加入群組後綁定，之前的紀錄沿用；不能改綁到另一個帳號）
- 事件：`PlayerCreated`、`PlayerLinkedToLine`
- 識別規則：member 用「群組 + lineUserId」找，guest 用「群組 + 名字」找。**同群組同名的 guest 視為同一人**
- 範圍限定在群組：同一個 LINE 使用者在兩個群組，會是兩個 Player

### Session（聚合根）
- 識別：`SessionId` = `groupId` + `WeekOf`，例如 `C123:2026-W48`
- 內含 `Attendance`（entity，身分是 `PlayerId`）：`registeredBy`、`registeredAt`、`status: registered | cancelled`
- 行為：`open()`、`register(playerId, registeredBy, now)`、`cancel(playerId)`、`roster()`
- 不變條件：
  - 同一人不能重複報名，違反時丟 `AlreadyRegisteredError`
  - 只能取消已報名的人，違反時丟 `NotRegisteredError`
  - 取消後可以再報名，報名時間會更新，所以排到名單最後
- 事件：`PlayerRegistered`、`PlayerCancelled`
- 建立時機：本週第一個 `+1` 出現時（`Session.open`），所以**不需要 cron**

### 為什麼 Player 和 Session 是兩個聚合
- 聚合是一致性邊界。Session 的不變條件只需要 `playerId`，不需要球員名字。
- Player 跨很多週存在；改名、綁 LINE 和任何一場 Session 都無關。
- 一個 use case（例如 `+1`）會依序存 Player 和 Session 兩個聚合，但不放在同一個 domain 交易裡。

### Repository（port）
- `PlayerRepository`：`findById`、`findByLineUserId`、`findGuestByName`、`findByIds`、`save`
- `SessionRepository`：`findById`、`save`
- 目前綁 in-memory 實作，換 Postgres 時只改 `attendance.module.ts`

## 6. 一則訊息的流程

```
LINE webhook
 → line/presentation: 驗簽 guard、controller 快速回 200
 → line/application: HandleIncomingMessageUseCase
     1. 去重（webhookEventId）
     2. conversation.MessageClassifier.classify(text)
     3a. command
         register → RegisterAttendanceUseCase  ┐
         cancel   → CancelAttendanceUseCase    ├ attendance/application
         名單     → GetWeeklyRosterUseCase      ┘
         → 組回覆文字（含 AlreadyRegistered / NotRegistered 的錯誤提示）
     3b. reply   → 規則的回覆文字
     3c. ignored → 不回
 → line/infrastructure: reply(replyToken, text)
```

**RegisterAttendanceUseCase（`+1` / `+1 小明`）**
1. 找代報者：`findByLineUserId(groupId, userId)`，沒有就用 LINE 的 group member profile API 取名字，再 `Player.createMember` 並存檔
2. 有 `guestName` 時：`findGuestByName`，沒有就 `Player.createGuest` 並存檔；否則報名對象就是代報者本人
3. `WeekOf.containing(now)` → `SessionId.of(groupId, week)` → `findById`，沒有就 `Session.open`
4. `session.register(target.id, registrant.id, now)`，然後存檔

## 7. 下一步

1. `attendance/application`：`RegisterAttendanceUseCase`、`CancelAttendanceUseCase`、`GetWeeklyRosterUseCase`
2. `line` context：webhook、驗簽、去重、messaging client、`HandleIncomingMessageUseCase`
3. 填入 `REPLY_RULES` 的實際內容
4. Postgres repository

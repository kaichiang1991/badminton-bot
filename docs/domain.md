# Domain 設計

bot 的業務需求、bounded context 切分，以及各 context 的 domain model。
分層規則見 `AGENTS.md`；基礎設施與部署見 `docs/project-context.md`。

## 1. 需求

1. **解析群組指令並回覆**：群組訊息進來後，判斷是指令還是一般聊天（忽略）。回覆都需要查資料（動態），所以沒有固定文字的自動回覆；新增一種回覆就是新增一種指令。指令格式**寫死在程式**，改格式要重新部署。
2. **記錄每週打球的人**：群組成員用訊息報名；不在群組的人（臨打、朋友）由成員代報。**一週一場、不設人數上限**。
   - **打球日是週三**（目前寫死，之後改成可以用指令設定）。週四 00:00（台北時間）起，`+1` / `-1` / `名單` 都是針對**下週三**那場；週一到週三（含週三當天）針對本週三那場。
3. **季租**（domain 與開場已實作，管理指令規劃中）：群組以「季」租場地，一季 = 起始日 + 次數。季租成員每場**自動報名**，不來的人自己 `-1`；其他人是臨打，要自己 `+1`。整團停打的週用 `/pause` 暫停，那週不算次數，最後一場往後延。
4. 用 DDD 分層實作。

暫不做：費用分攤（之後可能新增 `billing` context）、人數上限 / 候補。

## 2. 通用語言（Ubiquitous Language）

| 詞 | 意思 | 程式裡 |
|---|---|---|
| 球員 | 打球的人，範圍限定在一個群組。可能有 LINE 帳號（`lineUserId`），也可能只有名字（由別人代報） | `Player` |
| 季 | 群組租場地的一段期間：起始日 + 次數 N，涵蓋 N 個非暫停的打球日。同一群組同時只有一季 | `Season` |
| 目前這一季 | 最後一場還沒打完的那一季（包含還沒開始的） | `SeasonRepository.findCurrent` |
| 季租成員 | 這一季付了季租的球員，每場自動報名。只能是有 LINE 帳號的球員 | `Season.memberIds` |
| 臨打 | 不是目前這一季季租成員的球員，要自己 `+1`（或被代報） | — |
| 暫停 | 整團某週停打（例如休館），那週不開場、不算季的次數 | `Season.pausedWeeks` |
| 場次 | 某群組某一週的打球（一週一場），以打球日所在的週識別 | `Session` |
| 週 | ISO 週，台北時間、週一開始，例如 `2026-W48` | `WeekOf` |
| 打球日 | 每週打球的星期幾，目前固定週三 | `PlaySchedule` |
| 目前場次 | 指令針對的那一場：打球日當天（含）以前是本週，打球日隔天起是下週 | `PlaySchedule.sessionWeekFor(now)` |
| 報名 / 取消 | 球員加入 / 退出目前場次。取消也叫「請假」（個人） | `Session.register()` / `cancel()` |
| 代報者 | 發出報名訊息的人（暫不記錄） | — |
| 名單 | 目前場次報名中的球員，依報名時間排序 | `Session.roster` |
| 指令 | 會觸發動作的訊息（`+1`、`-1`、`請假`、`名單`、`ping`、`/season` 等季租管理指令） | `Command` |

> 舊版的「成員 / guest」（`Player.type`，由有沒有 `lineUserId` 推導）已廢除：有沒有 LINE 帳號只影響**怎麼找到這個球員**，和季租無關。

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
     │ group  │  │ conversation   │  指令？忽略？
     └────────┘  └──┬─────────────┘
                    │ Command
             ┌──────▼──────────┐
             │ attendance      │  Player、Session、Season
             └─────────────────┘
```

| Context | 職責 | 存資料 | 狀態 |
|---|---|---|---|
| `line` | Anti-Corruption Layer：驗簽、`webhookEventId` 去重、把 LINE JSON 轉成內部訊息、reply / push。**不放業務邏輯** | 去重紀錄 | 已實作（`ping` 回 `pong`，`+1` / `-1` 交給 `attendance` 報名 / 取消） |
| `group` | bot 進出群組 | 是 | 未實作 |
| `conversation` | 解析指令 | 否 | 實作中 |
| `attendance` | 球員、每週場次、報名、季租 | 是 | 實作中（`Season` 已實作，季租管理的 use case 規劃中） |

**context 之間的規則**
- 跨 context 只傳 ID（字串）和 DTO，不引用其他 context 的聚合或值物件。所以 `attendance` 的 `groupId` 是 `string`，不是 `group` 的 `GroupId`。
- 協調者是 `line/application` 的 `HandleIncomingMessageUseCase`；`conversation` 和 `attendance` 彼此不認識。
- `line` 用 port 接其他 context：`line/application/ports/` 定義需要的介面（例如 `MessageInterpreter`），`line/infrastructure/` 的 adapter 呼叫其他 context **application 層**的 use case 並回傳 `line` 自己的型別。所以 `line/application` 不 import 任何其他 context。
- **型別各自定義，轉換能省就省**：domain 型別、對外 DTO、`line` 自己的型別分開宣告（各是一個邊界的契約），但形狀一樣時直接回傳，靠 TypeScript 的結構型別檢查相容；形狀不同時編譯會失敗，那時才寫轉換函式。
- 其他 context 只 export application 的 use case（例如 `ConversationModule` export `ParseCommandUseCase`），domain 不對外。

## 4. `conversation`

沒有狀態也沒有 repository，全部在 domain 層。

| 類型 | 名稱 | 說明 |
|---|---|---|
| Value Object | `Matcher` | `keyword`（包含）/ `exact`（完全相等）/ `regex`；`match` 回傳 regex 的 named groups，`CommandParser` 用它取名字 |
| Type | `Command` | `register{name?}` / `cancel{name?}`（`name` 有值是代報）/ `show-roster` / `ping` / `open-season{startDate, count}` / `add-season-members{mentionedUserIds}` / `pause{date?}` / `resume{date?}` / `show-season`（`/detail`）/ `invalid-usage{command}`（斜線指令參數不對） |
| Domain Service | `CommandParser` | `parse(text, mentionedUserIds): Command \| null`，`null` 代表一般聊天（忽略） |

**日常指令**（`+` / `-` 和數字 `1` 都接受半形與全形）

| 訊息 | 意思 |
|---|---|
| `+1` | 自己報名目前場次 |
| `+1 小明` / `小明 +1` / `小明+1` | 幫小明報名 |
| `-1` / `-1 小明` / `小明 -1` / `小明-1` | 取消 |
| `請假` / `請假 小明` / `小明 請假` | 同 `-1`：個人這週不來（季租成員也是用它或 `-1`，照樣算次數）。整團停打是 `/pause`。名字前後都可以，但和 `請假` 之間**一定要有空白**（`明天請假`、`小明請假` 不是指令，避免把聊天當成請假） |
| `名單` | 列出目前場次的名單 |
| `ping` | 測試 bot 是否正常，回 `pong` |

- 名字在後：和 `+1` 之間**要有空白**（`+1小明`、`+10` 不是指令）
- 名字在前：空白可有可無，名字本身不能有空白（`今天 好累 +1` 不是指令）
- 已知誤判：`1+1`、`B-1` 會被當成指令

**季租管理指令**（`/season`、`/add`、`/pause`、`/resume` 已實作，`/detail` 實作中：`attendance`、`conversation` 已完成，`line` 還沒接）：用 `/` 開頭，和聊天內容與日常指令分開。群組裡任何人都能下。

| 訊息 | 意思 |
|---|---|
| `/season 2026/12/2 12` | 開季：起始日、次數。第一場是起始日當天或之後的第一個打球日。回覆第一場的日期與次數；不列推算的最後一場（要看用 `/detail`） |
| `/add @A @B` | 把 mention 到的人加入目前這一季（一次可多人）。沒有 mention（或 mention 到的只有 bot 自己 / `@All`）回用法提示。逐人處理：已是成員的略過、查不到 LINE profile 的略過，其餘照加；回覆分別列出這三種人（查不到的只列人數） |
| `/pause` / `/pause 2026/12/30` | 暫停目前場次那週 / 指定的打球日。指定的日期**一定要是打球日**（不是的話回「不是打球日」，不會自動挪到最近的打球日）。成功時回被暫停的日期與順延後的最後一場；已暫停、不在季的期間內、已經打過、沒有季租各有對應的回覆 |
| `/resume` / `/resume 2026/12/30` | 取消暫停，參數規則同 `/pause`（指定的日期一定要是打球日）。成功時回恢復的日期與提前後的最後一場；沒有暫停、那週已經過了、沒有季租各有對應的回覆 |
| `/detail` | 目前這一季：期間（第一場～推算的最後一場）、剩餘次數、暫停的日期（依日期排序，已經過去的也列）、成員（依加入順序）。沒有參數，多帶參數回用法提示。唯讀：不開場、不存檔。沒有目前這一季（還沒開季或已結束）回「目前沒有季租」；還沒開始的季照常顯示 |

- 不支援季中退租、刪季
- `/season` 的次數上限是 30，在 `conversation` 解析時擋（`Season` 推算打球週是逐週算的，不設上限會被亂填的大數字卡住）
- 斜線指令的參數不對（少參數、日期格式錯或不存在、次數不是 1～30 的整數）：回該指令的用法提示，不是忽略；不認得的 `/xxx` 才忽略。`conversation` 回 `invalid-usage{command}`，提示文字由 `line` 組
- `/season` 的起始日在過去**不擋**：過去的打球週直接算已打；整季都在過去的話，季會建立但馬上就不是目前這一季
- mention：`line` 把 webhook 的 `mention.mentionees[].userId` 轉成 userId 清單，用 `ParseCommandInput.of(text, mentionedUserIds)` 傳進來；mention 到 bot 自己（mentionee 的 `isSelf`）或 `@All` 的由 `line` 濾掉。`conversation` 不知道 LINE 的 mention 格式，只看這份清單、不看文字裡的 `@名字`，並去掉重複的人
- `/add` 一次 mention 多人時**整批照做、逐人處理**（已決定），不會因為其中一個人有狀況就整批拒絕：
  - 已經是季租成員：略過，不是錯誤；回覆裡列出「已經在季裡」的人
  - 查不到 LINE profile（例如已退群）：略過那個人並在回覆裡說明，其他人照常加入。只有還沒有 Player 的人才需要查 profile，所以查不到的人也不會建立 Player
  - 其餘的人：加入這一季（沒有 Player 的先用 profile 的名字建立）
  - 沒有目前這一季：整個指令回「目前沒有季租，請先用 /season 開季」，不建立 Player
  - 回覆裡查不到 profile 的人沒有名字可列，只回人數
  - 同一次 `/add` 的人彼此之間不保證照 mention 的順序；只保證排在原本的成員 / 名單上的人後面（`/detail` 的「依加入順序」因此只到「每次 `/add`」的粒度）
  - 跟本人 `+1` 不同：`+1` 的 profile API 失敗是整個指令沒有回覆；`/add` 是 `line` 逐人接住失敗，只略過那一個人

## 5. `attendance`

```
attendance (bounded context)
├── Player   (aggregate root)
├── Session  (aggregate root)
│    ├── Attendance (entity，只能透過 Session 修改)
│    └── SessionId = groupId + WeekOf (value object)
└── Season   (aggregate root)
```

### Player（聚合根）
- 欄位：`id: PlayerId`、`groupId`、`displayName`、`lineUserId | null`
- **不再有 `type`**（`Player.type`、`PlayerType`、`PlayerCreated.playerType` 已移除）。有沒有 `lineUserId` 只決定識別方式；季租與否看 `Season`
- 工廠方法：`createWithLineUser()`、`createByName()`；還原用 `restore()`
- 行為：`linkLineUser()`（只有名字的球員之後綁定 LINE 帳號，之前的紀錄沿用；不能改綁到另一個帳號）、`rename()`（暫緩）
- 事件：`PlayerCreated`、`PlayerLinkedToLine`
- 識別規則：有 LINE 帳號的用「群組 + lineUserId」找，沒有的用「群組 + 名字」找。**同群組同名、沒有 LINE 帳號的球員視為同一人**
- 範圍限定在群組：同一個 LINE 使用者在兩個群組，會是兩個 Player，所以查詢一律要帶 `groupId`
- displayName 來源：
  - 本人 `+1`、被 `/add @...`：LINE 群組成員 profile API 的 displayName，只在 Player 不存在時查
  - 代報（`+1 小明`）：訊息裡的名字
- 已知問題：代報的名字和有 LINE 帳號的球員同名時會是兩個 Player（名字不唯一，不自動合併）

### Session（聚合根）
- 識別：`SessionId` = `groupId` + `WeekOf`，例如 `C123:2026-W48`
- 內含 `Attendance`（entity，身分是 `PlayerId`）：`registeredAt`。取消就從 Session 移除，不留 `canceled` 狀態
- 行為：`open(id, now)`、`register(playerId, now)`、`cancel(playerId, now)`、`roster`（getter，依 `registeredAt` 排序）；還原用 `restore()`
- 不記錄代報者（`registeredBy`）：目前沒有需求用到，`+1 小明` 因此不需要查代報者的 Player；之後要做再加
- 不變條件：
  - 同一人不能重複報名，違反時丟 `AlreadyRegisteredError`
  - 只能取消已報名的人，違反時丟 `NotRegisteredError`
  - 取消後可以再報名，報名時間會更新，所以排到名單最後
- 名單排序：依 `registeredAt`，同時間依放入順序（JS `sort` 是穩定排序）。中間有人取消，後面的人順位自動往前。Postgres 的 `attendances` 有 `position` 欄位（repository 存檔時依放入順序寫入），讀回時 `ORDER BY registered_at, position` 保留放入順序，domain 不加序號
- 事件：`SessionOpened`、`AttendanceRegistered`、`AttendanceCanceled`
- 建立時機：`+1`、`-1` **任一個**碰到目前場次、場次不存在時就開場（`Session.open`，暫停週除外），所以**不需要 cron**。這樣季租成員在任何人 `+1` 之前先 `-1` 也能取消
  - 規劃中：`名單` 也一樣會開場，才看得到季租成員
  - `Session.open(id, now, seasonMemberIds)` 開場時依加入季租的順序把季租成員報名進去（`registeredAt` = `now`），觸發開場的人之後才報名，所以排在季租成員後面
  - 季租成員自己 `+1` 觸發開場：回 `registered`（對本人來說就是報名成功）；場次已開之後再 `+1` 才是 `already-registered`

### Season（聚合根，實作中）
- 範圍限定在群組。欄位：`id`、`groupId`、`firstWeek: WeekOf`（第一場所在的週）、`count`（次數 N）、`memberIds: PlayerId[]`（依加入順序）、`pausedWeeks: WeekOf[]`
- 不存起始日：指令的起始日（不必是週三）在呼叫端轉成 `firstWeek = PLAY_SCHEDULE.sessionWeekFor(startDate)`，剛好是「起始日當天或之後的第一個打球日」所在的週
- 推算（不存）：
  - 季的打球週（`playWeeks`）：從 `firstWeek` 起每週一場，跳過 `pausedWeeks`，共 N 週；最後一場（`lastWeek`）= 第 N 個非暫停的打球週
  - 已打次數（`playedCount(currentWeek)`）：打球週早於 `currentWeek` 的數量；`currentWeek` 由呼叫端用 `PlaySchedule.sessionWeekFor(now)` 算，domain 不碰時區
- 行為：
  - `open(...)`：開季
  - `reschedule(firstWeek, count, currentWeek, now)`（暫緩，見 `src/modules/attendance/README.md` Step 4）：第一場打之前可以重下 `/season` 覆蓋，保留成員與暫停；之後丟錯
  - `addMember(playerId, now)`：已經是成員丟 `AlreadySeasonMemberError`
  - `pause(week, currentWeek, now)`：必須是季內、還沒打（≥ `currentWeek`）、還沒暫停的打球週；否則丟 `CannotPauseError`（`already-paused` / `not-a-play-week` / `already-played`）
  - `resume(week, currentWeek, now)`：必須是已暫停、還沒打的週；否則丟 `CannotResumeError`（`not-paused` / `already-played`）
- 不變條件：`count ≥ 1`；同一群組同時只有一季：目前這一季的最後一場打完之前，`/season` 不能建新的季（只能在第一場前覆蓋）
- 季外（沒有目前這一季）：沒有自動報名、不能暫停，只有臨打 `+1`
- 為什麼放在 `attendance` 而不是獨立 context：成員是 `PlayerId`、開場要帶季租名單、暫停影響場次，三者都和 Player / Session 綁在一起；拆開只會多出互相呼叫的 port。之後做 `billing` 有需要再拆

**季中異動**
- `/add` 時目前場次已開：新加入的人也報名進目前場次（排最後）；已在名單上就略過。場次還沒開就不開場；暫停週、季還沒開始的週不動場次；原本就是成員的人不會被報名（自己 `-1` 過的不會被加回去）
- `/pause` 時目前場次已開：報名資料保留但不再使用，不提醒；那週的 `+1` / `-1` / `名單` 都回「這週暫停」
- `/resume`：之後那週照常開場

### PlaySchedule（值物件）
- 打球日（ISO 星期：週一 = 1 … 週日 = 7），目前寫死 `PlaySchedule.weekly(3)`（週三），放在 domain 的常數
- `sessionWeekFor(now): WeekOf`：台北時間的星期 ≤ 打球日 → `WeekOf.containing(now)`；> 打球日 → 下一週
  - 週三打球：週一到週三 → 本週；週四到週日 → 下週
  - 例：`2026-11-26`（週四）→ `2026-W49`（12/2 那場），不是 `2026-W48`
- `register`、`cancel`、`名單` 都用它算目前場次，三者一定要一致
- `SessionId` 不變（`groupId` + `WeekOf`）：`WeekOf` 是打球日所在的週
- 之後改成用指令設定：每個群組存自己的 `PlaySchedule`（由 repository 讀取），use case 改成依 `groupId` 取得，不再用常數

### 為什麼 Player 和 Session 是兩個聚合
- 聚合是一致性邊界。Session 的不變條件只需要 `playerId`，不需要球員名字。
- Player 跨很多週存在；改名、綁 LINE 和任何一場 Session 都無關。
- 一個 use case（例如 `+1`）會依序存 Player 和 Session 兩個聚合，但不放在同一個 domain 交易裡。

### Repository（port，`domain/ports/`）
- `PlayerRepository`：`findById`（尚未實作）、`findByGroupAndLineUserId`、`findUnlinkedByName`（只找沒綁 LINE 的）、`findAllByIds`、`save`
  - `findAllByIds(ids)`：一次找一批球員（組名單用），找不到的略過、不保證順序
- `SessionRepository`：`findById`、`save`
- `SeasonRepository`：`findCurrent(groupId, currentWeek)`（最後一場 ≥ `currentWeek` 的那一季，沒有回 `null`）、`save`。最後一場是推算的，Postgres 實作撈該群組所有季再在程式裡過濾
- 回傳聚合（`Player`、`Session`），不回傳 DTO；轉成 DTO 是 use case 的事
- `attendance.module.ts` 綁的是 Postgres（Prisma）實作；in-memory 實作留給 use case 的單元測試

### Use case（application/）
- `FindPlayerByLineUserUseCase`：`FindPlayerByLineUserInput.of({ groupId, lineUserId })` → `PlayerDto | null`，給 `line` 判斷要不要查 LINE profile
- `RegisterAttendanceUseCase`：`RegisterAttendanceInput.self(...)` / `.proxy(...)`（本人 / 代報）→ 結果 DTO（`registered` / `already-registered` / `paused`）
- `CancelAttendanceUseCase`：`CancelAttendanceInput.self(...)` / `.proxy(...)` → 結果 DTO（`canceled` / `not-registered` / `paused`）；找不到 Player 算 `not-registered`，不建立 Player；跟 `+1` 一樣會開場
- `GetWeeklyRosterUseCase`
- `OpenSeasonUseCase`：`OpenSeasonInput.of({ groupId, startDate, count, now })` → 結果 DTO（`opened{firstDate, count}` / `season-exists`）；已有目前這一季（含還沒開始的）就拒絕
- `AddSeasonMembersUseCase`：`AddSeasonMembersInput.of(groupId, members, now)` → 結果 DTO（`added{added, alreadyMembers}` / `no-season`）；不存在的 Player 用 profile API 的名字建立，由 `line` 先查好帶進來，同 `+1`；`AlreadySeasonMemberError` 在 use case 內轉成結果；查不到 profile 的人由 `line` 先濾掉，不會進到 use case（已完成，`line` 經 `SeasonManager.addMembers` 接上）
- `PauseSessionUseCase`：`PauseSessionInput.current({ groupId, now })` / `.onDate({ groupId, date, now })` → 結果 DTO（`paused{playDate, lastDate}` / `no-season` / `not-a-play-day{date}` / `already-paused` / `outside-season` / `already-played`）；`CannotPauseError` 在 use case 內轉成結果；只改 `Season`，不動 `Session`（已完成，`line` 經 `SeasonManager.pauseSession` 接上）
- `ResumeSessionUseCase`：input 與 `PauseSessionUseCase` 同形狀 → 結果 DTO（`resumed{playDate, lastDate}` / `no-season` / `not-a-play-day{date}` / `not-paused` / `already-played`）；`CannotResumeError` 在 use case 內轉成結果；只改 `Season`，不動 `Session`（已完成，`line` 經 `SeasonManager.resumeSession` 接上）
- `GetSeasonDetailUseCase`（`/detail`）：`GetSeasonDetailInput.of(groupId, now)` → 結果 DTO（`found{startDate, lastDate, pausedDates, remainingCount, members}` / `no-season`）；唯讀，只用 `SeasonRepository.findCurrent` 與 `PlayerRepository.findAllByIds`，不經 `CurrentSessionResolver`（不開場）（已完成，`line` 還沒接）
- 「找目前場次，不存在就依季租開場」是 register / cancel / roster 共用的步驟，由 application 層的 `CurrentSessionResolver` 負責；暫停週回 `paused` 結果（register、cancel 已改用，roster 規劃中）
- domain 的錯誤（`AlreadyRegisteredError` 等）在 use case 內 catch，轉成結果 DTO：其他 context 不能 import `attendance` 的 domain

## 6. 一則訊息的流程

```
LINE webhook
 → line/presentation: 驗簽 guard、controller 快速回 200
 → line/application: HandleIncomingMessageUseCase
     1. 去重（webhookEventId）
     2. conversation 的 ParseCommandUseCase（CommandParser.parse(text)）
     3a. Command
         register    → （見下方）RegisterAttendanceUseCase  ┐
         cancel      → CancelAttendanceUseCase              ├ attendance/application
         show-roster → GetWeeklyRosterUseCase                ┘
         ping        → 直接回 pong
         → 依結果 DTO 組回覆文字（含已報名 / 未報名的提示）
     3b. null → 不回
 → line/infrastructure: reply(replyToken, text)
```

**`+1`（本人）**：由 `line` 協調，`attendance` 不認識 LINE
1. `line`：`event.userId` 是 `null` 就無法報名本人，回提示文字（`MISSING_USER_ID_REPLY`）
2. `line` → `FindPlayerByLineUserUseCase(groupId, userId)`：找到就用它的 `displayName`
3. 找不到：`line` 的 `MemberProfileFetcher` 打 LINE 群組成員 profile API 取 displayName（不算訊息額度）
4. `line` → `RegisterAttendanceUseCase`（`RegisterAttendanceInput.self({ groupId, lineUserId, displayName, now })`）

**`+1 小明`（代報）**：不需要 `userId`、不呼叫 LINE API
- `line` → `RegisterAttendanceUseCase`（`RegisterAttendanceInput.proxy({ groupId, name, now })`）

**RegisterAttendanceUseCase 內部**
1. 找報名對象：
   - self：`findByGroupAndLineUserId`，沒有就 `Player.createWithLineUser` 並存檔
   - guest：`findUnlinkedByName`，沒有就 `Player.createByName` 並存檔
2. `PlaySchedule.sessionWeekFor(now)` → `SessionId.of(groupId, week)` → `findById`，沒有就 `Session.open`
3. `session.register(player.id, now)`：`AlreadyRegisteredError` 轉成 `already-registered`
4. 存檔，回 `registered`
5. 結果帶 `playDate`（那一場的打球日，`PlaySchedule.playDateOf(week)`）、`roster`（整場名單 `{ name, walkIn }[]`，季租成員在前、臨打在後，兩群各自依報名時間排序；`walkIn` 是臨打：這週是季的打球週、而且不是季租成員）、`absentees`（這週請假的季租成員的名字：不在名單上的季租成員）與 `position`（這次報名的人在 `roster` 上的順位）。`registered` 與 `already-registered` 都帶完整名單
   - 名字用 `PlayerRepository.findAllByIds(session.roster 的 id)` 一次查回來，再照 `session.roster` 的順序排（repository 不保證順序）
   - session 裡有 `playerId` 卻找不到 `Player` 時丟錯（資料壞了），不回空白
6. `line` 用 `playDate`、`roster`、`absentees` 回覆 `2026/11/25\n1. 小明\n2. 阿華（臨打）\n\n請假：大雄`（沒有人請假就沒有最後那段）

**`-1`（本人）**：取消不建立 Player，不需要名字
1. `line`：`event.userId` 是 `null` 就回 `MISSING_USER_ID_REPLY`
2. `line` → `CancelAttendanceUseCase`（`CancelAttendanceInput.self({ groupId, lineUserId, now })`），不打 LINE profile API

**`-1 小明`（代報）**：不需要 `userId`
- `line` → `CancelAttendanceUseCase`（`CancelAttendanceInput.proxy({ groupId, name, now })`）

**CancelAttendanceUseCase 內部**
1. 找目前場次（共用的 `CurrentSessionResolver`，見下方）：暫停週直接回 `paused`；沒有場次就開場
2. 找取消對象（self：`findByGroupAndLineUserId`；guest：`findUnlinkedByName`），找不到**不建立**
3. Player 不存在 → `not-registered`；`session.cancel` 丟 `NotRegisteredError` → `not-registered`
4. 存檔，回 `canceled`，結果帶 `playerName`（self 找不到 Player 時是 `null`）、`playDate`、`roster`、`absentees`（取消後的名單與請假的季租成員，形狀同 register）
5. `line`：`canceled` 只回名單；`not-registered` 前面多一行 `小明 不在名單上！`（`playerName` 是 `null` 時用 `你不在名單上！`）；`paused` 回 `2026/11/25 這週暫停`

**季租對上面流程的影響**（已實作）
- RegisterAttendanceUseCase、CancelAttendanceUseCase 的「找這週的 session」都改成共用的「找目前場次」：
  1. `SeasonRepository.findCurrent` 取目前這一季
  2. 這週是暫停週 → 回 `paused`（`line` 回「這週暫停」），不開場
  3. 找 session，沒有就 `Session.open(id, now, 這週是季的打球週 ? season.memberIds : [])` 並**立刻存檔**（由共用元件存，不等 use case：`already-registered` / `not-registered` 時 use case 不存 session，新開的場次會消失）
  - 回傳 `{ kind: 'paused', week }` 或 `{ kind: 'open', week, session, isNew }`，細節見 `src/modules/attendance/README.md` Step 7
- RegisterAttendanceUseCase 把「找目前場次」移到第 1 步（找 / 建立 Player 之前）：**暫停週不建立 Player**，直接回 `{ status: 'paused', playDate, roster: [] }`（沒有 `playerName`、`position`，結果是用 `status` 分辨的 union）
- CancelAttendanceUseCase 也把「找目前場次」放在第 1 步：暫停週不查 Player，回 `{ status: 'paused', playDate, roster: [] }`（同樣是 union，沒有 `playerName`）
- 所以 `-1` 不再出現「這週沒開場」；本人 `-1` 找不到 Player 仍回 `not-registered`

`now` 用 webhook 事件的 `occurredAt`；`PlayerId` 由 `PlayerIdGenerator` port（`application/ports/`）產生，測試可固定。

## 7. 下一步

1. ~~`attendance`：`PlaySchedule`、repository（in-memory）、`FindPlayerByLineUserUseCase`、`RegisterAttendanceUseCase`，接到 `line`（含 `MemberProfileFetcher`）~~（已完成，`+1` 待接測試帳號實測）
2. ~~`CancelAttendanceUseCase`，接到 `line` 的 `-1`~~（已完成，`-1` 待接測試帳號實測）、`GetWeeklyRosterUseCase`，`conversation` 補 `名單`
3. ~~移除 `Player.type`，member / guest 命名清理~~（已完成）
4. ~~`Season` 聚合、`SeasonRepository`（in-memory）、開場改成「任一指令開場 + 季租自動報名」~~（已完成；`reschedule` 暫緩，`名單` 的開場等 `GetWeeklyRosterUseCase`）
5. 季租管理指令：`conversation` 解析 `/season`、`/add`、`/pause`、`/resume`、`/detail`（含 mention），`line` 傳入 mentionees 並接上各 use case（`/season`、`/add`、`/pause`、`/resume` 已完成，待接測試帳號實測；`/detail` 的 `attendance`、`conversation` 已完成，剩 `line`）
6. Postgres repository

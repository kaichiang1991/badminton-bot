# attendance context

記錄每週打球的人：球員（`Player`）、每週場次（`Session`）、報名與取消。

**狀態：實作中**（domain、in-memory repository、`FindPlayerByLineUserUseCase`、`RegisterAttendanceUseCase`、`CancelAttendanceUseCase` 完成，`line` 的 `+1` / `-1` 已接上；接下來是 `GetWeeklyRosterUseCase`）

## 已完成

- `domain/week-of.ts`：`WeekOf`，ISO 週，台北時間、週一開始
  - `WeekOf.containing(now)`：某個時間點在台北時間是哪一週；台北是 UTC+8 且沒有夏令時間，所以直接加 8 小時再用 UTC 算，不需要時間套件
  - `WeekOf.parse('2026-W48')`：從字串還原，格式或週數不合法（`2026-W00`、只有 52 週的年份給 `W53`）丟 `Invalid week`
  - `year`、`week`、`toString()`（`2026-W48`）
  - 一週屬於哪一年由該週的週四決定，所以 12 月底可能是下一年的 `W01`、1 月初可能是上一年的 `W53`
- `domain/session-id.ts`：`SessionId`，場次的識別 = `groupId` + `WeekOf`
  - `SessionId.of(groupId, week)`，`groupId` 空白丟 `groupId cannot be empty`
  - `groupId`、`week`（回傳 `WeekOf`）、`toString()`（`C123:2026-W48`，in-memory repository 的 `Map` key 用它）
  - props 存 `{ groupId, week: string }`，不存 `WeekOf` 物件：`ValueObject.equals` 用 `JSON.stringify` 比較，只放基本型別才穩定
  - 不提供 `parse('C123:2026-W48')`：Postgres 預計存 `group_id`、`week` 兩欄，用 `of` + `WeekOf.parse` 還原即可，需要時再加
- `domain/player-id.ts`：`PlayerId`，包一個字串
  - `PlayerId.of(value)`，空白丟 `PlayerId cannot be empty`；`value`、`toString()`
  - 只包裝、不產生 id：產生方式之後在 application 層注入，測試才能固定 id
- `domain/player-events.ts`：`PlayerCreated`、`PlayerLinkedToLine`，欄位只放字串（跨 context 只傳 ID），`eventName` 是字面值型別
- `domain/session-events.ts`：`SessionOpened`、`AttendanceRegistered`、`AttendanceCanceled`，欄位只放字串，`sessionId` 用 `SessionId.toString()` 的形式
- `domain/attendance.ts`：`Attendance` entity，一筆報名（`playerId` + `registeredAt`），身分是 `playerId`；只能透過 `Session` 建立與移除
- `domain/session-errors.ts`：`AlreadyRegisteredError`、`NotRegisteredError`，具名 class 並帶 `playerId`（application 層用 instanceof 分辨來決定回覆文字）
- `domain/player.ts`：`Player` 聚合根（`rename` 暫緩，其餘完成）
  - `createWithLineUser({ id, groupId, displayName, lineUserId, now })`、`createByName({ id, groupId, displayName, now })`，都記錄 `PlayerCreated`
  - `restore({ id, groupId, displayName, lineUserId })`：從 repository 還原，不驗證、不記錄事件
  - `linkLineUser(lineUserId, now)`：只有名字的球員綁定 LINE 帳號，記錄 `PlayerLinkedToLine`；已綁定或空白 `lineUserId` 丟錯
  - `displayName` trim 後不能空白；`groupId`、`lineUserId` 不能空白但照原樣存
  - 沒有 `type`：有沒有 `lineUserId` 只決定識別方式，和季租無關（見 `docs/domain.md` §2）

- `domain/session.ts`：`Session` 聚合根
  - `Session.open(sessionId, openAt)`：記錄 `SessionOpened`
  - `register(playerId, now)`：重複報名丟 `AlreadyRegisteredError`，記錄 `AttendanceRegistered`
  - `cancel(playerId, now)`：未報名丟 `NotRegisteredError`，記錄 `AttendanceCanceled`；取消後再報名排到最後（移除後重新 push）
  - `roster` getter：回傳依 `registeredAt` 排序的 `Attendance` copy，外部改不到內部狀態
  - `restore({ id, attendances })`：從 repository 還原，不驗證、不記錄事件，傳入的陣列會複製一份
- `domain/play-schedule.ts`：`PlaySchedule` 值物件與 `PLAY_SCHEDULE`（寫死週三），`sessionWeekFor(now)` 算目前場次的週，`playDateOf(week)` 算那一週的打球日（`YYYY-MM-DD`，底層是 `WeekOf.dateOf(isoWeekday)`）
- `domain/ports/`：`PlayerRepository`（`findByGroupAndLineUserId`、`findUnlinkedByName`、`findAllByIds`、`save`）、`SessionRepository`（`findById`、`save`）
- `infrastructure/`：`InMemoryPlayerRepository`、`InMemorySessionRepository`（`empty()` / `with(...)`，測試也直接用它們當 fake）、`UuidPlayerIdGenerator`
- `application/ports/player-id-generator.ts`：`PlayerIdGenerator` port，測試用固定序號的 fake
- `application/find-player-by-line-user.use-case.ts`：`FindPlayerByLineUserUseCase`，`FindPlayerByLineUserInput.of({ groupId, lineUserId })` → `PlayerDto | null`
- `application/register-attendance.use-case.ts`：`RegisterAttendanceUseCase`
  - `RegisterAttendanceInput.self({ groupId, lineUserId, displayName, now })` / `.proxy({ groupId, name, now })`（本人 / 代報）
  - 報名對象放在 `target`（discriminated union，`kind: 'self' | 'proxy'`），`switch` / `if` 判斷 `kind` 後 TypeScript 會收窄型別，不需要 `!`；`CancelAttendanceInput` 同樣形狀，但 self 不帶名字
  - self 用 `findByGroupAndLineUserId`、proxy 用 `findUnlinkedByName` 找 Player，找不到才 `createWithLineUser` / `createByName` 並存檔（既有的不重存）
  - `PLAY_SCHEDULE.sessionWeekFor(now)` 算 `SessionId`，找不到就 `Session.open`
  - 回傳 `RegisterAttendanceResult`：`{ status: 'registered' | 'already-registered', playerName, position, playDate, roster }`，`playDate` 是報名那一場的打球日（台北日期 `YYYY-MM-DD`），`roster` 是整場名單的名字（依報名時間排序，兩種 status 都帶；session 裡的人找不到 `Player` 時丟錯）；`AlreadyRegisteredError` 在 use case 內轉成 `already-registered`，此時不存 session（`register` 先檢查再修改，session 沒變）
  - `playerName` 用 repository 裡的名字，不是這次 input 的名字（`rename` 還沒做）
- `application/cancel-attendance.use-case.ts`：`CancelAttendanceUseCase`
  - `CancelAttendanceInput.self({ groupId, lineUserId, now })` / `.proxy({ groupId, name, now })`；self 不帶名字（取消不建立 Player，不需要為了名字打 LINE profile API）
  - self 用 `findByGroupAndLineUserId`、proxy 用 `findUnlinkedByName` 找 Player，**找不到不建立**
  - 回傳 `CancelAttendanceResult`：`{ status: 'canceled' | 'not-registered', playerName, playDate, roster }`，`roster` 是取消後的名單
  - `not-registered` 的三種情況，都不存 session：
    - Player 不存在
    - 這週的 session 不存在：直接回 `roster: []`，**不 `Session.open`**（取消不該有開場次的副作用）
    - Player 存在但不在這週名單：`session.cancel` 丟的 `NotRegisteredError` 在 use case 內轉成結果（「沒報名不能取消」只由 domain 判斷，跟 register catch `AlreadyRegisteredError` 一致）
  - `playerName`：找得到 Player 用 repository 的名字；找不到時 guest 用指令裡的名字，self 是 `null`（`line` 回覆時自行處理）
- `attendance.module.ts`：repository 綁 in-memory（`useValue`，全 app 共用一份），`PlayerIdGenerator` 綁 `UuidPlayerIdGenerator`；export `FindPlayerByLineUserUseCase`、`RegisterAttendanceUseCase`、`CancelAttendanceUseCase`
  - `attendance.module.spec.ts` 確認 DI 綁定完整，以及 use case 之間共用同一份 repository（register 後 cancel 找得到）

## 職責

- 群組成員用訊息報名或取消目前場次
- 成員可以代報不在群組的人（臨打、朋友）
- 列出目前場次的名單（依報名時間排序）
- 規則：**一週一場、不設人數上限**
- 打球日週三（寫死）：週四 00:00（台北時間）起，指令都針對下週三那場

暫不做：費用分攤（之後另開 `billing` context）、人數上限 / 候補。

## 預計的 domain model

```
attendance
├── Player   (aggregate root)
└── Session  (aggregate root)
     ├── Attendance (entity，只能透過 Session 修改)
     └── SessionId = groupId + WeekOf (value object)
```

**Player**
- 範圍限定在一個群組，同一個 LINE 使用者在兩個群組會是兩個 Player
- `member`：有 `lineUserId`，用「群組 + lineUserId」找
- `guest`：沒有 `lineUserId`，用「群組 + 名字」找；同群組同名的 guest 視為同一人
- guest 之後加入群組，可以 `linkLineUser()` 綁定，之前的紀錄沿用

**Session**
- 識別：`groupId` + `WeekOf`（打球日所在的 ISO 週，台北時間，週一開始，例如 `C123:2026-W48`）
- 行為：`open`、`register`、`cancel`、`roster`
- 不變條件：不能重複報名（`AlreadyRegisteredError`），只能取消已報名的人（`NotRegisteredError`）；取消後再報名會排到最後
- 目前場次的第一個 `+1` 出現時才建立，所以**不需要 cron**

**PlaySchedule（值物件）**
- 打球日，目前寫死週三：`PlaySchedule.weekly(3)`（ISO 星期，週一 = 1）
- `sessionWeekFor(now)`：台北時間的星期 ≤ 打球日 → 本週；> 打球日 → 下週
- `register` / `cancel` / `名單` 都用它算目前場次
- 之後改成每個群組用指令設定，存在 repository

**Repository（port）**
- `PlayerRepository`（`domain/ports/`）：`findByGroupAndLineUserId`、`findUnlinkedByName`、`findAllByIds`（組名單時查名字用，找不到的略過、不保證順序）、`save`（已完成）；`findById` 之後補
- `SessionRepository`（`domain/ports/`）：`findById`、`save`（已完成）

## 預計的 use case（application/）

- ~~`FindPlayerByLineUserUseCase`（`line` 判斷要不要查 LINE profile）~~（已完成）
- ~~`RegisterAttendanceUseCase`（`+1` / `+1 小明`）~~（已完成）
- ~~`CancelAttendanceUseCase`（`-1` / `-1 小明`）~~（已完成，`line` 已接上）
- `GetWeeklyRosterUseCase`（`名單`）

詳細流程見 `docs/domain.md` §6。

### `register` 時的「開新場次」規劃

收到 `register` 指令時，不需要比較「上一次 session 的時間」——`SessionId = groupId + WeekOf`
已經把這個判斷吸收進身分設計：

```
week = PLAY_SCHEDULE.sessionWeekFor(now)   // 目前場次是哪一週（週三打球：週四起算下週）
sessionId = SessionId.of(groupId, week)
session = await sessionRepository.findById(sessionId)
if (session === null) {
  session = Session.open(sessionId, now)   // 上一場打完了 → 自動開新場次
}
session.register(playerId, now)
await sessionRepository.save(session)
```

- 打球日（含）以前 → 找得到同一場 → 直接報名
- 打球日隔天起 → `week` 變成下週 → `SessionId` 不同 → 找不到 → `Session.open` 開新場次
- 所以不用存「上一次 session 的時間」、不用 cron，打完的 Session 留著不動即可

### 實作順序（register 這條路打通）

0. ~~`domain/play-schedule.ts`：`PlaySchedule` 值物件 + 寫死週三的常數~~
1. ~~`domain/ports/session.repository.ts`：`SessionRepository` 介面~~
2. ~~`domain/ports/player.repository.ts`：`PlayerRepository` 介面，回傳 `Player`，不回傳 DTO~~
3. ~~`infrastructure/in-memory-session.repository.ts`：`Map<string, Session>`，key 用 `SessionId.toString()`~~
4. ~~`infrastructure/in-memory-player.repository.ts`~~
5. ~~`application/find-player-by-line-user.use-case.ts`：`FindPlayerByLineUserUseCase`~~
6. ~~`application/register-attendance.use-case.ts`：本人與代報都完成；`AlreadyRegisteredError` 轉成結果 DTO（`line` 不能 import `attendance` 的 domain）~~
7. ~~`attendance.module.ts`：綁定介面到 in-memory 實作，export `FindPlayerByLineUserUseCase`、`RegisterAttendanceUseCase`（之後加上 `CancelAttendanceUseCase`）~~
8. ~~`line`：`register` 時先 `FindPlayerByLineUserUseCase`，找不到才用 LINE profile API 取名字，再呼叫 `RegisterAttendanceUseCase`（取代固定文字）~~（流程見 `src/modules/line/README.md` 的「`+1` 的流程」；還沒接測試用官方帳號實測）

### 待整理

- `RegisterAttendanceUseCase.execute` 可以抽成 `findOrCreateMember` / `findOrCreateGuest`
- `findUnlinkedByName` 照原樣比對名字，目前靠 `CommandParser` 先 trim；其他呼叫端傳入前後有空白的名字會重複建立代報的球員
- 同一個 `lineUserId` 在不同群組是不同 Player，目前只有一個群組在用，還沒有測試
- 組名單（`RegisterAttendanceUseCase.getSessionRosterNames`）抽成 `RosterQuery`，見下方「名單查詢（RosterQuery）規劃」

### 名單查詢（RosterQuery）規劃

`getSessionRosterNames` 同時用到 `Session` 和 `Player`，但**不要收進任何一個 repository 或聚合**：

- 一個聚合一個 repository，repo 只存取自己的聚合；`SessionRepository` 回傳 player 名字就會跨過聚合邊界
- 聚合之間只用 ID 參照，`Session` 不能自己載入 `Player`
- 它本質是「把兩個聚合的資料組成給人看的名單」，是讀取用的 query（read model），不是 feature envy 該搬進物件的行為

做法（輕量 CQRS：寫入走聚合 + repository，讀取走 query）：

```
application/ports/roster.query.ts          ← abstract class RosterQuery（當 DI token）
infrastructure/in-memory-roster.query.ts   ← 用 SessionRepository + PlayerRepository 組（現在 use case 裡的邏輯）
（之後）infrastructure/postgres-roster.query.ts ← 一個 JOIN，ORDER BY 報名時間
```

- 介面例如 `namesOf(sessionId): Promise<string[]>`，或回 DTO（`{ name, position }[]`）
- 放 `application/ports/`，不是 `domain/ports/`：它不是存取聚合的 repository，是 use case 需要的讀取能力
- 「session 有人但找不到 `Player` 就丟錯」的資料完整性檢查一起搬過去
- `attendance.module.ts` 綁定到 in-memory 實作
- 時機：`RegisterAttendanceUseCase`、`CancelAttendanceUseCase`、`GetWeeklyRosterUseCase` 都需要，至少在第三個用到前抽出來，避免複製三份

### 報名對象的 displayName

- `+1`（本人）：LINE 的群組成員 profile API 取得的 displayName，只有 Player 不存在時才查；由 `line` 協調（`FindPlayerByLineUserUseCase` → profile API → `RegisterAttendanceUseCase`），`attendance` 不認識 LINE
- `+1 小明`（代報）：用訊息裡的名字，`findUnlinkedByName` 找不到就 `Player.createByName`
- 已知問題：guest 名字和 member 同名時會是兩個 Player

## infrastructure/

- 目前是 in-memory repository，之後換成 Postgres（只改 `attendance.module.ts` 的綁定）
- Cloud Run 縮到 0 或重新部署時，in-memory 的資料會消失

## 被誰呼叫

- `line/application` 的 `HandleIncomingMessageUseCase` 依 `conversation` 回傳的 `Command` 呼叫這裡的 use case
- 跨 context 只傳 ID（字串）與 DTO，`groupId` 是 `string`，不 import `group` 的 `GroupId`

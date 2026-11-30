# attendance context

記錄每週打球的人：球員（`Player`）、每週場次（`Session`）、季租（`Season`）、報名與取消。

**狀態：實作中**（domain、in-memory repository、`FindPlayerByLineUserUseCase`、`RegisterAttendanceUseCase`、`CancelAttendanceUseCase` 完成，`line` 的 `+1` / `-1` 已接上；季租的 domain 與開場（`Season`、`CurrentSessionResolver`、暫停週）也完成，見下方「季租（Season）實作計畫」；`OpenSeasonUseCase`（`/season`）已完成並接到 `line`；`AddSeasonMembersUseCase`（`/add`）、`PauseSessionUseCase`（`/pause`）、`ResumeSessionUseCase`（`/resume`）也已完成並接到 `line`；`GetSeasonDetailUseCase`（`/detail`）也已完成並接到 `line`；接下來是 `GetWeeklyRosterUseCase`）

## 已完成

- `domain/week-of.ts`：`WeekOf`，ISO 週，台北時間、週一開始
  - `WeekOf.containing(now)`：某個時間點在台北時間是哪一週；台北是 UTC+8 且沒有夏令時間，所以直接加 8 小時再用 UTC 算，不需要時間套件
  - `WeekOf.parse('2026-W48')`：從字串還原，格式或週數不合法（`2026-W00`、只有 52 週的年份給 `W53`）丟 `Invalid week`
  - `year`、`week`、`toString()`（`2026-W48`）
  - `compareTo(other)`：先比年再比週，回負數 / 0 / 正數；`isBefore(other)`。不提供 `isAfter`，用 `other.isBefore(this)`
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
  - `Session.open(sessionId, openAt, seasonMemberIds = [])`：記錄 `SessionOpened`，再依序 `register(id, openAt)` 季租成員（各記一個 `AttendanceRegistered`）
    - `roster` 是穩定排序：同時間維持放入順序，所以季租成員照傳入順序，之後同一時間 `register` 的人排在後面（Postgres 的 `attendances.position` 存放入順序，同時間靠它排序）
    - 傳入重複 id 丟 `AlreadyRegisteredError`，由呼叫端保證不重複（`Season.addMember` 已擋）
  - `register(playerId, now)`：重複報名丟 `AlreadyRegisteredError`，記錄 `AttendanceRegistered`
  - `cancel(playerId, now)`：未報名丟 `NotRegisteredError`，記錄 `AttendanceCanceled`；取消後再報名排到最後（移除後重新 push）
  - `roster` getter：回傳依 `registeredAt` 排序的 `Attendance` copy，外部改不到內部狀態
  - `restore({ id, attendances })`：從 repository 還原，不驗證、不記錄事件，傳入的陣列會複製一份
- `domain/season-id.ts`：`SeasonId`，跟 `PlayerId` 一樣只包裝字串、空白丟錯；不用 `groupId + firstWeek` 組成（`reschedule` 會改 `firstWeek`）
- `domain/season-events.ts`：`SeasonOpened`（`seasonId`、`groupId`、`firstWeek` 字串、`count`）、`SeasonMemberAdded`、`SeasonWeekPaused`、`SeasonWeekResumed`（`week` 是字串）
- `domain/season-errors.ts`：`AlreadySeasonMemberError`（帶 `playerId`）、`CannotPauseError`、`CannotResumeError`（帶 `week` 與 `reason`，`reason` 是字面值 union，`line` 之後依原因 `switch` 決定回覆）
- `domain/season.ts`：`Season` 聚合根（`reschedule` 是 Step 4，暫緩）
  - `open({ id, groupId, firstWeek, count, now })`：`groupId` 不能空白、`count` 必須是 ≥ 1 的整數，記錄 `SeasonOpened`
  - `restore({ id, groupId, firstWeek, count, memberIds, pausedWeeks })`：不驗證、不記錄事件，陣列複製一份
  - 只存 `firstWeek`、`count`、`memberIds`、`pausedWeeks`，其餘推算：
    - `playWeeks`：從 `firstWeek` 起跳過暫停週，收滿 `count` 週
    - `lastWeek`：`playWeeks` 的最後一個，暫停會讓它往後延
    - `isPlayWeek(week)`、`isPaused(week)`
    - `playedCount(currentWeek)`：`playWeeks` 中早於 `currentWeek` 的數量，最多 `count`
  - 方法收 `currentWeek: WeekOf`，不收 `now`：`currentWeek` 由呼叫端用 `PLAY_SCHEDULE.sessionWeekFor(now)` 算，domain 不碰時區
  - 對外回傳的陣列都是 copy
  - `addMember(playerId, now)`：已是成員丟 `AlreadySeasonMemberError`，記錄 `SeasonMemberAdded`。「季租成員要有 LINE 帳號」不在這裡檢查（`Season` 只認得 `PlayerId`），由 3-3 的 use case 保證
  - `pause(week, currentWeek, now)`：依序檢查 `already-paused` → `not-a-play-week` → `already-played`（已暫停的週不在 `playWeeks`，要先查），記錄 `SeasonWeekPaused`；`week` 等於 `currentWeek` 可以暫停（還沒打）
  - `resume(week, currentWeek, now)`：`not-paused` → `already-played`，記錄 `SeasonWeekResumed`
  - 都是先檢查再修改：丟錯時狀態不變、不記錄事件
- `domain/play-schedule.ts`：`PlaySchedule` 值物件與 `PLAY_SCHEDULE`（寫死週三），`sessionWeekFor(now)` 算目前場次的週，`playDateOf(week)` 算那一週的打球日（`YYYY-MM-DD`，底層是 `WeekOf.dateOf(isoWeekday)`）
- `domain/ports/`：`PlayerRepository`（`findByGroupAndLineUserId`、`findUnlinkedByName`、`findAllByIds`、`save`）、`SessionRepository`（`findById`、`save`）、`SeasonRepository`（`findCurrent`、`save`）
  - `findCurrent(groupId, currentWeek)`：`lastWeek` 不早於 `currentWeek` 的那一季（包含還沒開始的）。`lastWeek` 是推算的、不存 DB，Postgres 實作撈該群組所有季再用 `season.lastWeek` 過濾，不另存 `last_week` 欄位
- `infrastructure/`：`InMemoryPlayerRepository`、`InMemorySessionRepository`、`InMemorySeasonRepository`（`empty()` / `with(...)`，測試也直接用它們當 fake）、`UuidPlayerIdGenerator`、`UuidSeasonIdGenerator`
- `application/ports/player-id-generator.ts`：`PlayerIdGenerator` port，測試用固定序號的 fake
- `application/ports/season-id-generator.ts`：`SeasonIdGenerator` port（`OpenSeasonUseCase` 用它產生 id）
- `application/current-session-resolver.ts`：`CurrentSessionResolver`，「找目前場次，沒有就依季租開場」的共用元件（`@Injectable` class，不是 use case；register、cancel 都用它，`名單` 之後也用它）
  - `resolve(groupId, now)` 的順序：
    1. `PLAY_SCHEDULE.sessionWeekFor(now)` 算目前場次的週
    2. `seasonRepository.findCurrent` 取目前這一季（可能是 `null`）
    3. 這週被季暫停 → 回 `paused`，不開場、不存檔（那週已經有 session 也一樣，資料保留但不使用）
    4. 找得到 session → 直接回，不重存
    5. 找不到 → `Session.open`，這週是季的打球週（`isPlayWeek`）才帶 `season.memberIds`，**開場後自己存檔**
  - 回傳 `CurrentSession`（discriminated union）：`{ kind: 'paused', week }` 或 `{ kind: 'open', week, session, isNew }`
    - 兩種都帶 `week`：暫停時沒有 session，use case 仍要用它算 `playDate`
    - `isNew` 由「`findById` 有沒有找到」決定，不看 session 身上的領域事件（事件留在聚合上不代表這次才開場），也不 `pullEvents`
  - 沒有季、季還沒開始、季已打完、只有別的群組有季：都是開空場
  - 由 resolver 存檔的原因見下方 Step 7
- `application/find-player-by-line-user/find-player-by-line-user.use-case.ts`：`FindPlayerByLineUserUseCase`，`FindPlayerByLineUserInput.of({ groupId, lineUserId })` → `PlayerDto | null`
- `application/register-attendance/register-attendance.use-case.ts`：`RegisterAttendanceUseCase`
  - `RegisterAttendanceInput.self({ groupId, lineUserId, displayName, now })` / `.proxy({ groupId, name, now })`（本人 / 代報）
  - 報名對象放在 `target`（discriminated union，`kind: 'self' | 'proxy'`），`switch` / `if` 判斷 `kind` 後 TypeScript 會收窄型別，不需要 `!`；`CancelAttendanceInput` 同樣形狀，但 self 不帶名字
  - self 用 `findByGroupAndLineUserId`、proxy 用 `findUnlinkedByName` 找 Player，找不到才 `createWithLineUser` / `createByName` 並存檔（既有的不重存）
  - 順序：`CurrentSessionResolver.resolve` → 暫停就回 `paused` → 找或建立 Player → `session.register` → 存檔。use case 不再自己算週、找場次、開場
  - resolve 放在最前面，所以**暫停週不建立 Player**（暫停週不留下任何資料）
  - 回傳 `RegisterAttendanceResult`，用 `status` 分辨的 union：
    - `{ status: 'registered' | 'already-registered', playerName, position, playDate, roster, absentees }`
    - `{ status: 'paused', playDate, roster: [] }`（沒有建立 Player，所以沒有 `playerName`、`position`、`absentees`）
    - `playDate` 是那一場的打球日（台北日期 `YYYY-MM-DD`，`PLAY_SCHEDULE.playDateOf(resolver 回的 week)`）
    - `roster`、`absentees` 由 `RosterAssembler` 組（`application/roster-assembler.ts`，register / cancel 共用；DTO 在 `application/roster.dto.ts`）：
      - `roster` 是整場名單 `{ name, walkIn }[]`（季租成員在前、臨打在後，兩群各自依報名時間排序，`position` 也照這個順序；session 裡的人找不到 `Player` 時丟錯）。`walkIn`（臨打）= 這週是季的打球週、而且這個人不是季租成員
      - `absentees` 是這週請假的季租成員的名字：季租成員裡不在名單上的人，依加入季租的順序
      - 這週不是季的打球週（沒有季、季還沒開始；`CurrentSessionResolver` 回的 `seasonMemberIds` 是 `null`）時，`walkIn` 一律 `false`、`absentees` 是空陣列
  - `AlreadyRegisteredError` 在 use case 內轉成結果，此時不存 session（`register` 先檢查再修改，session 沒變；新開的場 resolver 已經存過）：
    - 這次才開的場（`isNew`）→ `registered`：季租成員自己 `+1` 開場，已被自動報名，對本人來說就是報名成功
    - 既有的場 → `already-registered`
  - `playerName` 用 repository 裡的名字，不是這次 input 的名字（`rename` 還沒做）
- `application/cancel-attendance/cancel-attendance.use-case.ts`：`CancelAttendanceUseCase`
  - `CancelAttendanceInput.self({ groupId, lineUserId, now })` / `.proxy({ groupId, name, now })`；self 不帶名字（取消不建立 Player，不需要為了名字打 LINE profile API）
  - self 用 `findByGroupAndLineUserId`、proxy 用 `findUnlinkedByName` 找 Player，**找不到不建立**
  - 順序：`CurrentSessionResolver.resolve` → 暫停就回 `paused` → 找 Player → `session.cancel` → 存檔。use case 不再自己算週、找場次
  - resolve 放在最前面，所以暫停週不查 Player、不開場；其他週**一定會開場**（任一指令都會開場），季租成員在任何人 `+1` 之前 `-1` 也能取消
  - 回傳 `CancelAttendanceResult`，用 `status` 分辨的 union（跟 register 一致）：
    - `{ status: 'canceled' | 'not-registered', playerName, playDate, roster, absentees }`，`roster`、`absentees` 是取消後的名單與請假的季租成員（形狀同 register；季租成員 `-1` 後會出現在 `absentees`）
    - `{ status: 'paused', playDate, roster: [] }`（沒有 `playerName`）
  - `not-registered` 的兩種情況，use case 都不存 session（新開的場 resolver 已經存過，帶著的季租成員不會消失）：
    - Player 不存在
    - Player 存在但不在這週名單：`session.cancel` 丟的 `NotRegisteredError` 在 use case 內轉成結果（「沒報名不能取消」只由 domain 判斷，跟 register catch `AlreadyRegisteredError` 一致）
  - `playerName`：找得到 Player 用 repository 的名字；找不到時 guest 用指令裡的名字，self 是 `null`（`line` 回覆時自行處理）
- `attendance.module.ts`：repository 綁 Postgres（Prisma）實作（`useClass`，import `PrismaModule`），`PlayerIdGenerator` / `SeasonIdGenerator` 綁 UUID 實作，註冊 `CurrentSessionResolver`（只在 context 內部用，不 export）；export `FindPlayerByLineUserUseCase`、`RegisterAttendanceUseCase`、`CancelAttendanceUseCase`、`OpenSeasonUseCase`
  - `attendance.module.spec.ts` 確認 DI 綁定完整，以及 use case、resolver 之間共用同一份 repository（register 後 cancel 找得到；resolver 開的場從 `SessionRepository` 找得到）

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
- `application/open-season/open-season.use-case.ts`：`OpenSeasonUseCase`（`/season`）
  - `OpenSeasonInput.of({ groupId, startDate, count, now })`；`startDate` 是指令裡的起始日（台北日期 `YYYY-MM-DD`），不一定是打球日
  - 順序：`findCurrent(groupId, 目前場次的週)` → 已有目前這一季就回 `season-exists`（不存檔、不消耗 id）→ 算 `firstWeek` → `Season.open` → 存檔
  - 用到兩個不同的週，不要混用：`currentWeek` 從 `now` 算，只給 `findCurrent`；`firstWeek` 從 `startDate` 算，給 `Season.open` 和回傳的 `firstDate`
  - `firstWeek = PLAY_SCHEDULE.sessionWeekFor(startOfTaipeiDay(startDate))`：起始日當天或之後的第一個打球日所在的週（週三 → 當週；週四 → 下週）
  - 回傳 `OpenSeasonResult`，用 `status` 分辨的 union：
    - `{ status: 'opened', firstDate, count }`，`firstDate` 是第一場的打球日（`PLAY_SCHEDULE.playDateOf(firstWeek)`），不是輸入的起始日；不回最後一場
    - `{ status: 'season-exists' }`：包含還沒開始的季（`findCurrent` 也會回），`reschedule` 暫緩所以一律拒絕
  - 「同一群組同時只有一季」跨多個 `Season`，單一聚合判斷不了，所以由 use case 查 repository 後直接回結果，不丟錯誤也不記事件
  - **過去的起始日不擋**：過去的打球週直接算已打；整季都在過去時季會建立，但馬上就不是目前這一季，可以再開新的
  - 次數上限（30）在 `conversation` 解析時擋，這裡不重複檢查；`count ≥ 1` 仍是 `Season.open` 的不變條件
- `application/add-season-members/add-season-members.use-case.ts`：`AddSeasonMembersUseCase`（`/add`）
  - `AddSeasonMembersInput.of(groupId, members, now)`；`members` 是 `{ lineUserId, displayName }[]`，`displayName` 由 `line` 先查好帶進來（查不到 profile 的人不會進到這裡）
  - 順序：`findCurrent(groupId, 目前場次的週)` → 沒有目前這一季就回 `no-season`（不建立 Player）→ 逐人找 Player、沒有就用 `displayName` 建立 → `season.addMember` → 存季 → 目前場次已開就報名進去
  - 回傳 `AddSeasonMembersResult`，用 `status` 分辨的 union：
    - `{ status: 'added', added, alreadyMembers }`：兩個都是名字清單；全部都已是成員時 `added` 是空陣列，`status` 仍是 `added`
    - `{ status: 'no-season' }`：包含上一季已結束；還沒開始的季算目前這一季，可以加
  - 名字用 Player 現有的 `displayName`，不是 input 帶進來的（只有 Player 不存在時才用 input 的名字建立）
  - 只用 `lineUserId` 找 Player：代報建立的同名球員沒有綁 LINE，是另一個人，不合併
  - 已是成員：`AlreadySeasonMemberError` 在 use case 內接住，歸到 `alreadyMembers`，不整批拒絕
  - 目前場次：直接查 `sessionRepository.findById`，**不用 `CurrentSessionResolver`**（它會順便開場，`/add` 不開場）
    - 場次不存在：不開場，等之後有人 `+1` / `-1` 開場時自動報名
    - 場次已開且這週是季的打球週（`season.isPlayWeek`，暫停週與季開始前都不算）：新加入的人報名進去，排在原本的人後面；已在名單上的略過
    - 已是成員的人不會被報名進場次（自己 `-1` 過的人不會被加回去）
  - 順序：原本的成員 / 名單上的人在前，新加入的接在後面；**同一次 `/add` 的人彼此之間不保證照 mention 的順序**（逐人處理是 `Promise.all`，已決定不講究）
- `application/pause-session/pause-session.use-case.ts`：`PauseSessionUseCase`（`/pause`）
  - `PauseSessionInput.current({ groupId, now })`（目前場次那週）/ `.onDate({ groupId, date, now })`（指定的日期，`YYYY-MM-DD`）
  - 順序：`findCurrent(groupId, 目前場次的週)` → 沒有目前這一季就回 `no-season` → 算出要暫停的週 → `season.pause(week, currentWeek, now)` → 存季
  - 回傳 `PauseSessionResult`，用 `status` 分辨的 union（日期都是 `YYYY-MM-DD`）：
    - `{ status: 'paused', playDate, lastDate }`：`playDate` 是被暫停的那一場，`lastDate` 是暫停後季的最後一場（往後延一週）
    - `{ status: 'no-season' }`：季外不能暫停；先於日期的檢查
    - `{ status: 'not-a-play-day', date }`：指定的日期不是打球日（不是週三）
    - `{ status: 'already-paused' | 'outside-season' | 'already-played', playDate }`：`CannotPauseError` 在 use case 內接住，用 `reason` 對到 `status`（`not-a-play-week` 對外叫 `outside-season`：季還沒開始，或在最後一場之後）
  - **指定的日期一定要是打球日**：用 `PLAY_SCHEDULE.playWeekOn(date)`（不是打球日回 `null`），不像 `/season` 的起始日會往後找打球日。暫停錯一週的代價比較高，寧可請使用者重下
  - 沒給日期時暫停的是「目前場次那週」（`PLAY_SCHEDULE.sessionWeekFor(now)`）：打球日過了之後就是下一週
  - **只改 `Season`，不動 `Session`**：場次已開的話報名資料保留但不再使用；之後那週的 `+1` / `-1` 由 `CurrentSessionResolver` 回 `paused`。所以這個 use case 只需要 `SeasonRepository`
  - 可以暫停「因為先前的暫停而延出來的那一週」：`Season.playWeeks` 每次都重新推算
- `application/resume-session/resume-session.use-case.ts`：`ResumeSessionUseCase`（`/resume`），形狀跟 `PauseSessionUseCase` 對稱
  - `ResumeSessionInput.current({ groupId, now })` / `.onDate({ groupId, date, now })`
  - 順序：`findCurrent` → 沒有目前這一季就回 `no-season` → 算出要恢復的週（規則同 `/pause`）→ `season.resume(week, currentWeek, now)` → 存季
  - 回傳 `ResumeSessionResult`：
    - `{ status: 'resumed', playDate, lastDate }`：`lastDate` 是恢復後季的最後一場（往前移一週）
    - `{ status: 'no-season' }`、`{ status: 'not-a-play-day', date }`：同 `/pause`
    - `{ status: 'not-paused' | 'already-played', playDate }`：`CannotResumeError` 的 `reason` 和 `status` 同名，直接帶出去。季外的日期也是 `not-paused`（`Season.resume` 只看有沒有暫停）
  - 一樣**只改 `Season`，不動 `Session`**：暫停前場次已開的話，原本的名單直接沿用；還沒開的話，之後 `+1` / `-1` 照常開場並自動報名季租成員
- `application/get-season-detail/get-season-detail.use-case.ts`：`GetSeasonDetailUseCase`（`/detail`）
  - `GetSeasonDetailInput.of(groupId, now)`
  - 順序：`findCurrent(groupId, 目前場次的週)` → 沒有目前這一季就回 `no-season` → 用 `findAllByIds(season.memberIds)` 查名字 → 組結果
  - 回傳 `GetSeasonDetailResult`，用 `status` 分辨的 union（日期都是 `YYYY-MM-DD`）：
    - `{ status: 'found', startDate, lastDate, pausedDates, remainingCount, members }`
      - `startDate` / `lastDate`：第一場與推算的最後一場（暫停會讓最後一場往後延）
      - `pausedDates`：所有暫停的打球日，依日期排序（`Season.pausedWeeks` 排好的），已經過去的也列
      - `remainingCount`：`Season.remainCount(currentWeek)`，`count - playedCount`；目前場次那週還沒打，算在剩餘裡；台北週四 00:00 起那週算已打
      - `members`：季租成員的名字，依加入季租的順序（照 `memberIds` 對回去，`findAllByIds` 不保證順序）；成員找不到 `Player` 丟錯（資料壞了，比照 `RosterAssembler`）
    - `{ status: 'no-season' }`：還沒開季或上一季已結束；還沒開始的季算目前這一季，照常回 `found`
  - **唯讀**：不存檔，也不經 `CurrentSessionResolver`（它會開場，`/detail` 不開場）
  - 沒有用 `RosterAssembler`：它組的是某一場的名單（要 `Session`、標臨打與請假），`/detail` 只有 `Season`。共用的只有「依 id 順序查名字」那幾行，目前各寫一份
- `Season.pausedWeeks` 依週排序回傳（存的是暫停的先後）；`Season.remainCount(currentWeek)` 是 `count - playedCount(currentWeek)`
- `domain/play-schedule.ts` 的 `playWeekOn(date)`：台北日期是打球日就回它所在的週，不是回 `null`；`/pause`、`/resume` 共用
- `domain/taipei-time.ts` 的 `startOfTaipeiDay(date)`：台北日期（`YYYY-MM-DD`）當天 00:00 的時間點，字串不合法丟 `Invalid date`。寫明 `+08:00`，不靠 `new Date('YYYY-MM-DD')` 被當成 UTC 的巧合
- `SessionRepository`（`domain/ports/`）：`findById`、`save`（已完成）

## 預計的 use case（application/）

- ~~`FindPlayerByLineUserUseCase`（`line` 判斷要不要查 LINE profile）~~（已完成）
- ~~`RegisterAttendanceUseCase`（`+1` / `+1 小明`）~~（已完成）
- ~~`CancelAttendanceUseCase`（`-1` / `-1 小明`）~~（已完成，`line` 已接上）
- ~~`OpenSeasonUseCase`（`/season`）~~（已完成，`line` 已接上）
- `GetWeeklyRosterUseCase`（`名單`）
- ~~`AddSeasonMembersUseCase`（`/add`）~~（已完成，由 `AttendanceModule` export，`line` 已接上）
- ~~`PauseSessionUseCase`（`/pause`）~~（已完成，由 `AttendanceModule` export，`line` 已接上）
- ~~`ResumeSessionUseCase`（`/resume`）~~（已完成，由 `AttendanceModule` export，`line` 已接上）
- ~~`GetSeasonDetailUseCase`（`/detail`）~~（已完成，由 `AttendanceModule` export，`line` 已接上）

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
5. ~~`application/find-player-by-line-user/find-player-by-line-user.use-case.ts`：`FindPlayerByLineUserUseCase`~~
6. ~~`application/register-attendance/register-attendance.use-case.ts`：本人與代報都完成；`AlreadyRegisteredError` 轉成結果 DTO（`line` 不能 import `attendance` 的 domain）~~
7. ~~`attendance.module.ts`：綁定介面到 in-memory 實作，export `FindPlayerByLineUserUseCase`、`RegisterAttendanceUseCase`（之後加上 `CancelAttendanceUseCase`）~~
8. ~~`line`：`register` 時先 `FindPlayerByLineUserUseCase`，找不到才用 LINE profile API 取名字，再呼叫 `RegisterAttendanceUseCase`（取代固定文字）~~（流程見 `src/modules/line/README.md` 的「`+1` 的流程」；還沒接測試用官方帳號實測）

### 待整理

- `RegisterAttendanceUseCase.execute` 可以抽成 `findOrCreateMember` / `findOrCreateGuest`
- `findUnlinkedByName` 照原樣比對名字，目前靠 `CommandParser` 先 trim；其他呼叫端傳入前後有空白的名字會重複建立代報的球員
- 同一個 `lineUserId` 在不同群組是不同 Player，目前只有一個群組在用，還沒有測試
- 組名單已經收到 `RosterAssembler`（application 的共用元件，直接用 `PlayerRepository`）；還沒抽成 `RosterQuery` port，見下方「名單查詢（RosterQuery）規劃」

### 名單查詢（RosterQuery）規劃

組名單（現在的 `RosterAssembler`）同時用到 `Session`、`Season` 的成員和 `Player`，但**不要收進任何一個 repository 或聚合**：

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
- 已知問題：代報的名字和有 LINE 帳號的球員同名時會是兩個 Player

## 季租（Season）實作計畫

規格見 `docs/domain.md` §5 `Season` 與「季中異動」；整體順序見 `docs/project-context.md` §8 的第 3 步。
這裡是 **3-2**（domain + application 支援季租）。`/season`、`/add`、`/pause`、`/resume`、`/detail` 指令是 3-3，所以 3-2 做完還不能從 LINE 操作，只靠單元測試驗證。

每一步都能單獨跑 `npm run lint && npm test && npx tsc --noEmit`、單獨 commit，**依序做**（後面會用到前面的）。

### 已定的設計

1. **`Season` 不存起始日，存 `firstWeek: WeekOf`**：「起始日當天或之後的第一個打球日」剛好等於 `PLAY_SCHEDULE.sessionWeekFor(startDate)`，直接重用。日期字串的解析放在 3-3（`conversation` / `line`）。
2. **`SeasonId` 由產生器產生**（比照 `PlayerId` + `PlayerIdGenerator`），不用 `groupId + firstWeek`：`reschedule` 會改 `firstWeek`，id 不能跟著變。
3. **「已打」= 打球週早於目前場次週**（`week.isBefore(PLAY_SCHEDULE.sessionWeekFor(now))`）。`Season` 的方法一律收 `currentWeek: WeekOf`，不收 `now` 來算週（`now` 只用在事件的 `occurredAt`），domain 不碰時區。

### 步驟

| # | 範圍 | 內容 | 狀態 |
|---|---|---|---|
| 1 | `domain/week-of.ts` | `WeekOf` 加比較：`compareTo`、`isBefore` | ✅ |
| 2 | `domain/season*.ts` | `Season` 骨架：`open`、`restore`、推算 `playWeeks` / `lastWeek` / `isPlayWeek` / `playedCount` | ✅ |
| 3 | `domain/season.ts` | `addMember`、`pause` / `resume` 與不變條件 | ✅ |
| 4 | `domain/season.ts` | `reschedule`：第一場打之前才能改 | TODO（暫緩，少用；3-3 前沒有它，`/season` 在季進行中一律拒絕） |
| 5 | `domain/ports` + `infrastructure` + `application/ports` | `SeasonRepository`（`findCurrent`、`save`）、in-memory 實作、`SeasonIdGenerator` | ✅ |
| 6 | `domain/session.ts` | `Session.open(id, openAt, seasonMemberIds = [])`：開場時依序報名季租成員 | ✅ |
| 7 | `application` + `line` | 共用的「找目前場次」；register / cancel 改用它；暫停週回 `paused`，`line` 回「這週暫停」 | ✅ |

#### Step 1：`WeekOf` 比較

Season 要判斷「這週在不在季內」「打過了沒」，都是週的大小比較。

- `compareTo(other: WeekOf): number`：先比 `year` 再比 `week`，回負數 / 0 / 正數
- `isBefore(other: WeekOf): boolean`：`compareTo(other) < 0`
- 不另外寫 `isAfter`，需要時用 `other.isBefore(this)`

測試：同年不同週；跨年（例如 `2026-W53` 或 `2026-W52` 早於 `2027-W01`，先確認 2026 有沒有 W53）；同一週 `compareTo` 是 0、`isBefore` 是 false。

#### Step 2：`Season` 骨架

- `domain/season-id.ts`：`SeasonId`，跟 `PlayerId` 一樣只包裝字串、空白丟錯
- `domain/season.ts`（`AggregateRoot<SeasonId>`）：
  - 欄位：`id`、`groupId`、`firstWeek: WeekOf`、`count: number`、`memberIds: PlayerId[]`（依加入順序）、`pausedWeeks: WeekOf[]`
  - `static open({ id, groupId, firstWeek, count, now })`：`groupId` 不能空白；`count` 必須是 ≥ 1 的整數；記錄 `SeasonOpened`
  - `static restore(...)`：不驗證、不記事件，陣列複製一份
  - `get playWeeks(): WeekOf[]`：從 `firstWeek` 用 `next()` 往後走，跳過 `pausedWeeks`，收滿 `count` 週
  - `get lastWeek(): WeekOf`：`playWeeks` 的最後一週
  - `isPlayWeek(week)`：在 `playWeeks` 裡（用 `equals` 比）
  - `isPaused(week)`
  - `playedCount(currentWeek)`：`playWeeks` 中早於 `currentWeek` 的數量
  - 對外回傳陣列一律回 copy（比照 `Session.roster`）
- `domain/season-events.ts`：`SeasonOpened`（欄位只放字串，比照 `player-events.ts`）

測試重點：count = 1；`restore` 帶暫停週時 `lastWeek` 往後延；跨年；`playedCount` 在季前 = 0、季中、季後 = count。

#### Step 3：`addMember`、`pause` / `resume`

- `addMember(playerId, now)`：已經是成員丟 `AlreadySeasonMemberError`；記錄 `SeasonMemberAdded`
- `pause(week, currentWeek, now)`：`week` 必須是季的打球週（`isPlayWeek`），而且不早於 `currentWeek`（還沒打）；否則丟 `CannotPauseError`（帶原因，例如 `'not-a-play-week'` / `'already-played'`）。已暫停的週不在 `playWeeks` 裡，自然被擋。記錄 `SeasonWeekPaused`（暫停是 `Season` 的狀態，不是 `Session` 的）
- `resume(week, currentWeek, now)`：必須是已暫停、不早於 `currentWeek` 的週；否則丟 `CannotResumeError`。記錄 `SeasonWeekResumed`
- 錯誤放 `domain/season-errors.ts`，具名 class（比照 `session-errors.ts`），application 層用 `instanceof` 分辨後轉成結果 DTO

#### Step 4：`reschedule`（TODO，暫緩）

少用（開季設錯才需要），先跳過，Step 5 以後不依賴它。做的時候照下面：

- `reschedule(firstWeek, count, currentWeek, now)`：
  - `count` 從 `readonly count` 改成 `private _count` + getter
  - 檢查全部通過才改狀態：
    - `playedCount(currentWeek) > 0` → `CannotRescheduleError('already-started')`（不用 `firstWeek.isBefore(currentWeek)`：第一週被暫停時，一場都沒打也會被擋）
    - 新的 `firstWeek` 早於 `currentWeek` → `'first-week-passed'`（否則過去的週會變成「已打」）
    - `count` 驗證同 `open`（`requirePositiveInteger`）
  - 成員保留
  - 暫停週只保留新範圍內的：先設好 `_firstWeek`、`_count`，再 `filter((w) => !w.isBefore(firstWeek) && w.isBefore(this.lastWeek))`（範圍外的暫停週碰不到 `playWeeks` 的迴圈，不影響 `lastWeek`）。寫測試把這個行為鎖住
  - 記錄 `SeasonRescheduled(seasonId, firstWeek, count, occurredAt)`

#### Step 5：Repository 與 id 產生器

- `domain/ports/season.repository.ts`（abstract class）：
  - `findCurrent(groupId, currentWeek): Promise<Season | null>`：`lastWeek` 不早於 `currentWeek` 的那一季（同時只有一季，所以最多一個）
  - `save(season): Promise<void>`
- `infrastructure/in-memory-season.repository.ts`：比照 `InMemoryPlayerRepository` 的 `empty()` / `with(...)`
- `application/ports/season-id-generator.ts` + `infrastructure/uuid-season-id-generator.ts`
- `attendance.module.ts` 綁定兩者

#### Step 6：`Session.open` 帶季租成員

- 簽名改成 `open(sessionId, openAt, seasonMemberIds: PlayerId[] = [])`
- 記錄 `SessionOpened` 後依序 `register(id, openAt)`：`registeredAt` 都是 `openAt`，`roster` 是穩定排序，同時間維持放入順序
- 預設空陣列，現有 caller 不用改
- 測試：季租成員依傳入順序出現在 `roster`；之後的 `register` 排在他們後面；傳入重複 id 會丟 `AlreadyRegisteredError`（呼叫端保證不重複）

#### Step 7：application 串起來

可以再拆成 7a（resolver + register）、7b（cancel + line）。

- 新增共用元件 `application/current-session-resolver.ts`（`@Injectable` class，不是 use case）：
  1. `currentWeek = PLAY_SCHEDULE.sessionWeekFor(now)`
  2. `season = await seasonRepository.findCurrent(groupId, currentWeek)`
  3. `season?.isPaused(currentWeek)` → 回 `{ kind: 'paused', week }`（不開場；就算那週已經有 session，資料保留但不使用）
  4. 找 session；有就回 `{ kind: 'open', week, session, isNew: false }`
  5. 沒有就 `Session.open(id, now, season?.isPlayWeek(currentWeek) ? season.memberIds : [])`，**resolver 自己 `sessionRepository.save`**，回 `{ kind: 'open', week, session, isNew: true }`
  - 回傳型別 `CurrentSession` 是 discriminated union（`kind: 'paused' | 'open'`）
    - 兩種都帶 `week`：`paused` 時沒有 session，use case 仍要用 `PLAY_SCHEDULE.playDateOf(week)` 算 `playDate`，不用自己再算一次週
    - `isNew`：這次呼叫才開的場，只有 register 用（季租成員自己 `+1` 開場要回 `registered`）
  - 開場由 resolver 存檔，不交給 use case：use case 在 `already-registered`（季租成員自己 `+1` 開場）、`not-registered`（開場後 `-1` 的人不在名單）時不存 session，交給它們存的話，帶著季租成員的新場次會消失。「任一指令都會開場」由 resolver 保證
    - 代價：register / cancel 成功時同一個 session 存兩次（開場一次、異動後一次），可以接受
    - 用條件 `isPlayWeek` 而不是「有季」：`findCurrent` 也會回還沒開始的季，那幾週不自動報名
- `RegisterAttendanceUseCase`：
  - 改用 resolver，而且 **resolve 放在最前面**（找 / 建立 Player 之前）；`paused` 直接回 `{ status: 'paused', playDate, roster: [] }`
  - **暫停週不建立 Player**：暫停週不該留下任何資料（跟「暫停週不開場」一致），所以順序是 resolve → 暫停就回 → 找或建立 Player → `register`
    - 因此 `paused` 的結果沒有 `playerName`、`position`，`RegisterAttendanceResult` 是 discriminated union（用 `status` 分辨），不是只在 `status` 多一個值：
      - `{ status: 'registered' | 'already-registered', playerName, position, playDate, roster }`
      - `{ status: 'paused', playDate, roster: [] }`
    - 已知：本人 `+1` 時 `line` 會先 `FindPlayerByLineUserUseCase`、找不到再打 LINE profile API，才呼叫 register；暫停週遇到新的人，這次 profile API 會白打（不建立 Player，只是多一次呼叫），先不處理
  - 剛開場（`isNew`）而且報名者已被自動報進去（季租成員自己 `+1`）→ 回 `registered`，不是 `already-registered`
- `CancelAttendanceUseCase`：改用 resolver，「這週沒開場」那條路徑消失（任一指令都會開場）；resolve 一樣放在最前面，`paused` 回 `{ status: 'paused', playDate, roster: [] }`
- 結果 DTO（`register-attendance.result.ts`、`cancel-attendance.result.ts`）加 `paused`；`paused` 時 `roster` 為空陣列。register 的結果是 union（見上）；cancel 也用同樣的 union，`paused` 沒有 `playerName`（暫停週不查 Player；`line` 的回覆也用不到名字）
- `line`：`RegistrationOutcome` / `CancellationOutcome` 都是 union，多一個 `paused` 的形狀；`HandleIncomingMessageUseCase` 遇到 `paused` 回 `YYYY/MM/DD 這週暫停`
- `attendance.module.ts` 註冊 resolver
- resolver 的測試：沒有 session → 開場、`isNew: true`、repository 找得到那一場；已有 session → 回同一場、`isNew: false`；暫停週 → `paused`（已有 session 也一樣）；季的打球週開場 → 季租成員依序在 `roster`；季開始前的週、別的群組的季 → 不自動報名
- use case 的測試：沒有季 → 行為跟現在一樣；季的打球週第一個 `+1` → 季租成員在前、觸發者在後；季租成員自己 `+1` 開場 → `registered`；季租成員在任何人 `+1` 前 `-1` → `canceled`；暫停週 `+1` / `-1` → `paused`，而且沒有建立 Player（`playerRepository` 找不到這個人）；季開始前的週 → 不自動報名

`名單`（`GetWeeklyRosterUseCase`）之後也要用同一個 resolver。

## infrastructure/

- `attendance.module.ts` 綁的是 Postgres（Prisma）實作，三個 repository 都已換完；in-memory 的實作還在，只給 use case 的單元測試用
- 三個 Prisma repository：
  - `PrismaPlayerRepository`（`prisma-player.repository.ts`）：**已完成**，整合測試 `prisma-player.repository.int-spec.ts`
    - `save` 用 upsert（聚合不知道自己是不是新的）；`groupId` 不會變，update 只寫 `displayName`、`lineUserId`
    - 資料列 → 聚合用 `Player.restore`，不記錄領域事件
    - 違反 unique index（同群組同一個 LINE 帳號、同群組同名且沒綁 LINE）時，Prisma 丟 `P2002`，**目前不處理、直接往上丟**；只會在兩則訊息同時建立同一個人時發生，之後要處理就在 use case 重查一次
  - `PrismaSessionRepository`（`prisma-session.repository.ts`）：**已完成**，整合測試 `prisma-session.repository.int-spec.ts`
    - 聚合跨 `sessions`、`attendances` 兩張表：`findById` 用 `include` 一次讀齊，`save` 在同一個 transaction 寫完
    - `save` 整份名單換掉：upsert `sessions` → 刪掉這一場的 `attendances` → 照 `session.roster` 寫回，`position` 是在 `roster` 裡的位置。不比對差異
    - 讀回時 `ORDER BY registered_at, position`，和 `Session.roster` 的順序一致
    - `attendances.player_id` 有 FK：報名的 Player 要先存檔（use case 本來就是先存 Player 再存 Session）
    - 沒有 optimistic locking：兩個人同一瞬間 `+1`，後存的整份名單會蓋掉先存的
  - `PrismaSeasonRepository`（`prisma-season.repository.ts`）：**已完成**，整合測試 `prisma-season.repository.int-spec.ts`
    - 聚合跨 `seasons`、`season_members` 兩張表；`pausedWeeks` 是 `seasons.paused_weeks` 陣列欄位
    - `findCurrent`：撈該群組所有的季、還原成聚合，再用 `!season.lastWeek.isBefore(currentWeek)` 挑（`lastWeek` 是推算的，SQL 篩不了）。不能用 `isPlayWeek`：季開始前的週、暫停週都不是打球週，但季要找得到
    - 成員讀回時 `ORDER BY position`，維持加入順序
    - `save` 和 Session 同樣做法：upsert `seasons` → 刪掉這一季的 `season_members` → 照 `memberIds` 寫回，同一個 transaction
- `attendance.module.int-spec.ts` 確認 DI 綁定完整，也是整合測試（單獨載入 module 時要自己補 `ConfigModule`）
- 整合測試（`*.int-spec.ts`）對本機的 Postgres 跑：`npm run db:up` 後 `npm run test:int`，細節見 `docs/project-context.md` §5.1

## 被誰呼叫

- `line/application` 的 `HandleIncomingMessageUseCase` 依 `conversation` 回傳的 `Command` 呼叫這裡的 use case
- 跨 context 只傳 ID（字串）與 DTO，`groupId` 是 `string`，不 import `group` 的 `GroupId`

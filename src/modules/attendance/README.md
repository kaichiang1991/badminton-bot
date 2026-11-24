# attendance context

記錄每週打球的人：球員（`Player`）、每週場次（`Session`）、報名與取消。

**狀態：尚未實作**

## 職責

- 群組成員用訊息報名或取消本週場次
- 成員可以代報不在群組的人（臨打、朋友）
- 列出本週名單（依報名時間排序）
- 規則：**一週一場、不設人數上限**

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
- guest 之後加入群組，可以 `linkLineAccount()` 綁定，之前的紀錄沿用

**Session**
- 識別：`groupId` + `WeekOf`（ISO 週，台北時間，週一開始，例如 `C123:2026-W48`）
- 行為：`open`、`register`、`cancel`、`roster`
- 不變條件：不能重複報名（`AlreadyRegisteredError`），只能取消已報名的人（`NotRegisteredError`）；取消後再報名會排到最後
- 本週第一個 `+1` 出現時才建立，所以**不需要 cron**

**Repository（port）**
- `PlayerRepository`：`findById`、`findByLineUserId`、`findGuestByName`、`findByIds`、`save`
- `SessionRepository`：`findById`、`save`

## 預計的 use case（application/）

- `RegisterAttendanceUseCase`（`+1` / `+1 小明`）
- `CancelAttendanceUseCase`（`-1` / `-1 小明`）
- `GetWeeklyRosterUseCase`（`名單`）

詳細流程見 `docs/domain.md` §6。

## infrastructure/

- 先做 in-memory repository，之後換成 Postgres

## 被誰呼叫

- `line/application` 的 `HandleIncomingMessageUseCase` 依 `conversation` 回傳的 `Command` 呼叫這裡的 use case
- 跨 context 只傳 ID（字串）與 DTO，`groupId` 是 `string`，不 import `group` 的 `GroupId`

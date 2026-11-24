# group context

bot 所在的 LINE 群組：記錄 bot 加入、離開哪些群組。

**狀態：尚未實作**

## 職責

- bot 被邀請進群（LINE `join` 事件）→ 登記群組
- bot 被移出群組（LINE `leave` 事件）→ 標記離開
- bot 再次被邀進同一個群組 → 重新啟用，沿用原本的資料

不負責：群組成員、球員（屬於 `attendance`），以及訊息內容（屬於 `conversation`）。

## 預計的 domain model

| 類型 | 名稱 | 說明 |
|---|---|---|
| Aggregate Root | `Group` | 行為：`join` / `leave` / `rejoin` |
| Value Object | `GroupId` | LINE 的 `source.groupId` |
| Domain Event | `BotJoinedGroup`、`BotLeftGroup` | |
| Repository（port） | `GroupRepository` | `findById`、`save` |

## 預計的 use case（application/）

- `RegisterGroupUseCase`：收到 `join` 時呼叫。新群組就建立，離開過的群組就 `rejoin`
- `LeaveGroupUseCase`：收到 `leave` 時呼叫

## infrastructure/

- 先做 in-memory repository，之後換成 Postgres（`PostgresGroupRepository`），只改 `group.module.ts` 的綁定

## 被誰呼叫

- `line/application` 把 `join` / `leave` 事件轉給這裡的 use case

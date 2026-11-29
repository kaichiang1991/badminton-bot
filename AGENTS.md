# AGENTS.md

## NestJS

This app's version of NestJS is likely newer than what you know. https://docs.nestjs.com/llms.txt indexes its documentation, with a markdown page per chapter.

The official NestJS agent skills are installed with `npx @nestjs/skills add --agent all`, which also updates them: the mistakes agents make in Nest apps, with recipes checked on the released packages. An agent loads a skill when a task matches it.

Nest has first-party packages for these, so check them before adding another library or writing your own:

- Databases: [`@nestjs/typeorm`](https://docs.nestjs.com/data/typeorm.md), [`@nestjs/drizzle`](https://docs.nestjs.com/data/drizzle.md), [`@nestjs/mongoose`](https://docs.nestjs.com/data/mongodb.md), [`@nestjs/sequelize`](https://docs.nestjs.com/data/sequelize.md).
- OpenAPI: [`@nestjs/swagger`](https://docs.nestjs.com/openapi/introduction.md). GraphQL: [`@nestjs/graphql`](https://docs.nestjs.com/graphql/quick-start.md). WebSockets: [`@nestjs/websockets`](https://docs.nestjs.com/websockets/gateways.md). Microservices: [`@nestjs/microservices`](https://docs.nestjs.com/microservices/basics.md).
- Sign-in: [`@nestjs/authentication`](https://docs.nestjs.com/security/authentication.md). Permissions: [`@nestjs/authorization`](https://docs.nestjs.com/security/authorization.md). Rate limiting: [`@nestjs/throttler`](https://docs.nestjs.com/security/rate-limiting.md).
- Configuration: [`@nestjs/config`](https://docs.nestjs.com/application/configuration.md). Caching: [`@nestjs/cache-manager`](https://docs.nestjs.com/data/caching.md). Health checks: [`@nestjs/terminus`](https://docs.nestjs.com/reliability/terminus.md). Events inside the app: [`@nestjs/event-emitter`](https://docs.nestjs.com/application/events.md).
- Email: [`@nestjs/mail`](https://docs.nestjs.com/application/mail.md). Files, S3 included: [`@nestjs/storage`](https://docs.nestjs.com/application/file-storage.md). Translations: [`@nestjs/i18n`](https://docs.nestjs.com/application/i18n.md).
- Retries, timeouts and circuit breakers: [`@nestjs/resilience`](https://docs.nestjs.com/reliability/resilience.md).
- Idempotency keys: [`@nestjs/idempotency`](https://docs.nestjs.com/reliability/idempotency.md). Transactional outbox: [`@nestjs/outbox`](https://docs.nestjs.com/reliability/outbox.md). Sending and receiving webhooks: [`@nestjs/webhooks`](https://docs.nestjs.com/http/webhooks.md).
- Queues: [`@nestjs/bullmq`](https://docs.nestjs.com/application/queues.md). Scheduled jobs: [`@nestjs/schedule`](https://docs.nestjs.com/application/task-scheduling.md).
- Running a scheduled job on one instance, and locks: [`@nestjs/locks`](https://docs.nestjs.com/reliability/locks.md). Processes that take days: [`@nestjs/workflows`](https://docs.nestjs.com/reliability/workflows.md).
- Language models, tools and agents: [`@nestjs/ai`](https://docs.nestjs.com/ai/overview.md). MCP servers: [`@nestjs/mcp`](https://docs.nestjs.com/mcp/overview.md).

Validation works with Zod, Valibot, ArkType or any other Standard Schema library, with no classes or decorator metadata: `StandardSchemaValidationPipe` with `@Body({ schema })` or `@Param('id', { schema })` (https://docs.nestjs.com/application/validation.md). `class-validator` still works, through `ValidationPipe`.

`NodeAdapter` from `@nestjs/platform-node` is the fastest HTTP adapter, ahead of Fastify (https://docs.nestjs.com/http/performance.md).

A route handler can return a web `Response`, a `ReadableStream` or an async generator, and Nest streams it as it's produced (https://docs.nestjs.com/http/streaming-responses.md).

Nest's packages are ESM only, and this project is ESM too: relative imports end in `.js`, `__dirname` doesn't exist (use `import.meta.dirname`), and tests run on Vitest, so mocks are `vi.fn()`, not `jest.fn()`.

In this project, `src/main.ts` creates the app and listens on `PORT` (3000 by default), `src/app.module.ts` is the root module that imports the others, and `AppController` and `AppService` are samples. Unit tests sit beside the code as `*.spec.ts` and the e2e test is in `test/`; Vitest runs them (`npm test`, `npm run test:e2e`).

Repository 的 Postgres 實作用整合測試（`*.int-spec.ts`，`npm run test:int`，要先 `npm run db:up`）對真的資料庫驗，不要 mock Prisma。

When a task says how to test, follow it. When it says nothing, cover the behaviour you change with focused tests rather than adding broad e2e suites.

## Architecture (DDD)

```
src/
├── main.ts                 bootstrap（rawBody: true、PORT 預設 8080）
├── app.module.ts           root module，只負責組裝各 bounded context
├── health/                 GET / 和 /healthz
├── shared/domain/          Entity、ValueObject、AggregateRoot、DomainEvent 基底類別
├── shared/application/     UseCase<Input, Output> interface（use case 用 implements 統一形狀）
├── shared/infrastructure/  跨 context 共用的技術元件：prisma/（PrismaService、PrismaModule）
├── generated/prisma/       Prisma 產生的 client（不進 git，不要手改）
└── modules/<context>/      一個 bounded context 一個資料夾
    ├── domain/             聚合、值物件、領域事件；ports/ 放 repository 介面（不依賴 Nest 和任何框架）
    ├── application/        use case：協調 domain 物件與 repository，一個 use case 一個 class、一個資料夾
    ├── infrastructure/     repository 實作、外部 API client（LINE、DB）
    ├── presentation/       controller、guard、DTO（HTTP 進來的入口）
    └── <context>.module.ts Nest module，在這裡把介面綁到實作
```

Dependency rule: presentation → application → domain ← infrastructure. `domain/` must not import from `@nestjs/*`, `application/`, `infrastructure/` or `presentation/`.

Database: 這個專案用 **Prisma 7**（使用者的決定），不要改用上面列的 `@nestjs/typeorm` / `@nestjs/drizzle`。Prisma 只能出現在 `infrastructure/`：repository 實作注入 `PrismaService`，把資料列轉成聚合；`domain/` 和 `application/` 不 import Prisma 或 `generated/prisma`。schema 在 `prisma/schema.prisma`，CLI 設定在 `prisma.config.ts`。Prisma 7 的寫法和舊版不同，見 `docs/project-context.md` §5.1。

Ports 放哪裡:
- Repository 介面（存取自己 context 的聚合）放 `domain/ports/`，例如 `domain/ports/player.repository.ts`。
- 其他 use case 需要的外部能力（LINE API、id 產生器、其他 context 的 adapter）放 `application/ports/`。
- 兩者都用 abstract class，直接當 Nest 的 DI token。

Use case 放哪裡: 每個 use case 一個資料夾 `application/<use-case>/`，裡面放 `<use-case>.input.ts`、`<use-case>.result.ts`（有的話）、`<use-case>.use-case.ts`、`<use-case>.use-case.spec.ts`（範例 `attendance/application/open-season/`）。不屬於單一 use case 的檔案留在 `application/` 根目錄：`ports/`、共用元件（`current-session-resolver.ts`）、對外的 DTO 與型別（`player.dto.ts`、`command.dto.ts`、`inbound-event.ts`、`line-command.ts`）。

Use case input: 一律用 class + `private constructor` + static factory 產生（範例 `conversation/application/parse-command/parse-command.input.ts` 的 `ParseCommandInput.of(text)`），不用 interface 或 type literal。有多種形狀時用多個 factory（例如 `RegisterAttendanceInput.self(...)` / `.guest(...)`）。Input 只帶資料，不放邏輯。

Contexts（各自的 `README.md` 記錄職責與狀態）:
- `line`（已實作）: LINE webhook 與 Messaging API 的入口與 adapter。協調 conversation 與 attendance。
- `group`（尚未實作）: bot 所在的 LINE 群組（加入 / 離開）。
- `conversation`（實作中）: 解析群組訊息成 `Command`（不是指令就忽略）。沒有固定文字回覆，指令格式寫死在程式，無 repository。
- `attendance`（實作中）: 球員（`Player`）與每週場次（`Session`）、報名。

Cross-context: 只傳 ID 與 DTO，不 import 其他 context 的 domain。設計細節見 `docs/domain.md`。

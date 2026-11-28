import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ConversationModule } from '../conversation/conversation.module.js';
import { HandleIncomingMessageUseCase } from './application/handle-incoming-message/handle-incoming-message.use-case.js';
import { MessageInterpreter } from './application/ports/message-interpreter.js';
import { MessageSender } from './application/ports/message-sender.js';
import { ProcessedEventStore } from './application/ports/processed-event-store.js';
import { ConversationMessageInterpreter } from './infrastructure/conversation-message-interpreter.js';
import { InMemoryProcessedEventStore } from './infrastructure/in-memory-processed-event.store.js';
import { LineMessagingClient } from './infrastructure/line-messaging.client.js';
import { lineConfig } from './line.config.js';
import { LineSignatureGuard } from './presentation/line-signature.guard.js';
import { LineWebhookController } from './presentation/line-webhook.controller.js';
import { AttendanceModule } from '../attendance/attendance.module.js';
import { AttendanceRegistrar } from './application/ports/attendance-registrar.js';
import { AttendanceRegistrarAdapter } from './infrastructure/attendance-registrar.adapter.js';
import { MemberProfileFetcherAdapter } from './infrastructure/member-profile-fetcher.adapter.js';
import { MemberProfileFetcher } from './application/ports/member-profile-fetcher.js';
import { SeasonManager } from './application/ports/season-manager.js';
import { SeasonManagerAdapter } from './infrastructure/season-manager.adapter.js';

/**
 * 在這裡把 application 的 port 綁到 infrastructure 的實作。
 * 換成 Postgres 去重時，只改 ProcessedEventStore 那一行。
 * 其他 context（conversation）只在這裡 import，並透過 infrastructure 的 adapter 接到 port。
 */
@Module({
  imports: [
    ConfigModule.forFeature(lineConfig),
    ConversationModule,
    AttendanceModule,
  ],
  controllers: [LineWebhookController],
  providers: [
    LineSignatureGuard,
    HandleIncomingMessageUseCase,
    { provide: MessageSender, useClass: LineMessagingClient },
    { provide: MessageInterpreter, useClass: ConversationMessageInterpreter },
    {
      provide: ProcessedEventStore,
      useValue: new InMemoryProcessedEventStore(),
    },
    {
      provide: AttendanceRegistrar,
      useClass: AttendanceRegistrarAdapter,
    },
    { provide: MemberProfileFetcher, useClass: MemberProfileFetcherAdapter },
    { provide: SeasonManager, useClass: SeasonManagerAdapter },
  ],
})
export class LineModule {}

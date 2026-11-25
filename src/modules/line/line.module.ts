import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ConversationModule } from '../conversation/conversation.module.js';
import { HandleIncomingMessageUseCase } from './application/handle-incoming-message.use-case.js';
import { MessageSender } from './application/ports/message-sender.js';
import { ProcessedEventStore } from './application/ports/processed-event-store.js';
import { InMemoryProcessedEventStore } from './infrastructure/in-memory-processed-event.store.js';
import { LineMessagingClient } from './infrastructure/line-messaging.client.js';
import { lineConfig } from './line.config.js';
import { LineSignatureGuard } from './presentation/line-signature.guard.js';
import { LineWebhookController } from './presentation/line-webhook.controller.js';

/**
 * 在這裡把 application 的 port 綁到 infrastructure 的實作。
 * 換成 Postgres 去重時，只改 ProcessedEventStore 那一行。
 */
@Module({
  imports: [ConfigModule.forFeature(lineConfig), ConversationModule],
  controllers: [LineWebhookController],
  providers: [
    LineSignatureGuard,
    HandleIncomingMessageUseCase,
    { provide: MessageSender, useClass: LineMessagingClient },
    { provide: ProcessedEventStore, useValue: new InMemoryProcessedEventStore() },
  ],
})
export class LineModule {}

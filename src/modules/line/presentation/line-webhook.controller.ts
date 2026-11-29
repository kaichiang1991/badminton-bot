import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Logger,
  Post,
  UseGuards,
} from '@nestjs/common';
import { HandleIncomingMessageUseCase } from '../application/handle-incoming-message/handle-incoming-message.use-case.js';
import { LineSignatureGuard } from './line-signature.guard.js';
import type { LineWebhookBody } from './line-webhook.dto.js';
import { toInboundEvents } from './line-webhook.mapper.js';

@Controller('webhook')
export class LineWebhookController {
  private readonly logger = new Logger(LineWebhookController.name);

  constructor(
    private readonly handleIncomingMessage: HandleIncomingMessageUseCase,
  ) {}

  /**
   * 處理完才回應：Cloud Run 以要求計費，回應後 CPU 會被限速，不能丟到背景做。
   * 依序處理以保留訊息順序（例如同一人先 +1 再 -1）。
   * 單一事件失敗只記 log，仍回 200：回 500 會讓 LINE 重送，但去重已記下該事件，重送也不會再處理。
   */
  @Post()
  @HttpCode(HttpStatus.OK)
  @UseGuards(LineSignatureGuard)
  async receive(@Body() body: LineWebhookBody): Promise<void> {
    for (const event of toInboundEvents(body)) {
      try {
        await this.handleIncomingMessage.execute(event);
      } catch (error) {
        this.logger.error(
          `Failed to handle ${event.kind} event ${event.eventId}`,
          error instanceof Error ? error.stack : String(error),
        );
      }
    }
  }
}

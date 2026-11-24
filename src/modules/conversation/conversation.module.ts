import { Module } from '@nestjs/common';
import { MessageClassifier } from './domain/message-classifier.js';
import { REPLY_RULES } from './domain/reply-rules.js';

/**
 * conversation context：篩選群組訊息（指令 / 自動回覆 / 忽略）。
 * 規則寫死在程式，沒有 repository。domain service 不依賴 Nest，所以在這裡用 factory 組裝。
 */
@Module({
  providers: [
    {
      provide: MessageClassifier,
      useFactory: () => new MessageClassifier(REPLY_RULES),
    },
  ],
  exports: [MessageClassifier],
})
export class ConversationModule {}

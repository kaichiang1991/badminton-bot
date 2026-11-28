import { Module } from '@nestjs/common';
import { ParseCommandUseCase } from './application/parse-command/parse-command.use-case.js';

@Module({
  providers: [ParseCommandUseCase],
  exports: [ParseCommandUseCase],
})
export class ConversationModule {}

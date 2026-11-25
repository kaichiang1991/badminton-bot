import { Injectable } from '@nestjs/common';
import type { CommandDto } from '../../conversation/application/command.dto.js';
import { ParseCommandInput } from '../../conversation/application/parse-command.input.js';
import { ParseCommandUseCase } from '../../conversation/application/parse-command.use-case.js';
import type { LineCommand } from '../application/line-command.js';
import { MessageInterpreter } from '../application/ports/message-interpreter.js';

/**
 * MessageInterpreter 的實作：交給 conversation context 的 ParseCommandUseCase 解析，
 * 再把 CommandDto 轉成 line 自己的 LineCommand。
 * line 裡只有這裡（和 line.module.ts）認識 conversation。
 */
@Injectable()
export class ConversationMessageInterpreter extends MessageInterpreter {
  constructor(private readonly parseCommand: ParseCommandUseCase) {
    super();
  }

  interpret(text: string): LineCommand | null {
    const dto = this.parseCommand.execute(ParseCommandInput.of(text));
    return dto ? toLineCommand(dto) : null;
  }
}

/** 逐一轉換：CommandDto 新增 type 而這裡沒處理時，TypeScript 會在 default 報錯。 */
function toLineCommand(dto: CommandDto): LineCommand {
  switch (dto.type) {
    case 'register':
    case 'cancel':
      return dto.guestName
        ? { type: dto.type, guestName: dto.guestName }
        : { type: dto.type };
    default: {
      const unhandled: never = dto;
      throw new Error(`Unhandled command: ${JSON.stringify(unhandled)}`);
    }
  }
}

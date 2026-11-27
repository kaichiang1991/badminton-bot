import { Injectable } from '@nestjs/common';
import type { UseCase } from '../../../shared/application/index.js';
import type {
  BotJoinedGroup,
  BotLeftGroup,
  InboundEvent,
  TextMessageReceived,
} from './inbound-event.js';
import { MessageSender } from './ports/message-sender.js';
import { ProcessedEventStore } from './ports/processed-event-store.js';
import { MessageInterpreter } from './ports/message-interpreter.js';
import {
  AttendanceRegistrar,
  CancellationOutcome,
  RegistrationOutcome,
} from './ports/attendance-registrar.js';
import { MemberProfileFetcher } from './ports/member-profile-fetcher.js';
import type { LineCommand } from './line-command.js';

export const JOIN_GREETING =
  '大家好，我是羽球 bot 🏸' +
  '\n固定週三打球' +
  '\n自己報名請輸入+1' +
  '\n幫別人報名請輸入+1 名字' +
  '\n' +
  '\n自己請假請輸入-1 / 請假' +
  '\n幫別人請假請輸入-1 名字';

export const MISSING_USER_ID_REPLY = '讀不到你的 LINE 帳號，請先加我為好友';

/**
 * line context 的協調者：去重後依事件種類分派。
 * 之後這裡是唯一認識 group / conversation / attendance 的地方。
 */
@Injectable()
export class HandleIncomingMessageUseCase implements UseCase<
  InboundEvent,
  Promise<void>
> {
  constructor(
    private readonly processedEvents: ProcessedEventStore,
    private readonly sender: MessageSender,
    private readonly messageInterpreter: MessageInterpreter,
    private readonly attendance: AttendanceRegistrar,
    private readonly profiles: MemberProfileFetcher,
  ) {}

  /**
   * 去重放在最前面：先記下再處理（at-most-once）。
   * 處理失敗時事件已被記下，LINE 重送也不會再處理——寧可漏回一次，也不要重複報名。
   */
  async execute(event: InboundEvent): Promise<void> {
    const isNew = await this.processedEvents.markIfNew(event.eventId);
    if (!isNew) {
      return;
    }

    switch (event.kind) {
      case 'text-message':
        return this.onTextMessage(event);
      case 'bot-joined':
        return this.onBotJoined(event);
      case 'bot-left':
        return this.onBotLeft(event);
    }
  }

  private async onTextMessage(event: TextMessageReceived): Promise<void> {
    const command = this.messageInterpreter.interpret(event.text);
    if (command) {
      await this.sender.reply(
        event.replyToken,
        await this.handleCommand(command, event),
      );
    }
  }

  private async handleCommand(
    command: LineCommand,
    event: TextMessageReceived,
  ): Promise<string> {
    // 沒有 guestName 代表本人報名 / 取消，不接名字
    switch (command.type) {
      case 'register':
        return this.register(command.guestName, event);
      case 'cancel':
        return this.cancel(command.guestName, event);
      case 'ping':
        return 'pong';
      default: {
        const unhandled: never = command;
        throw new Error(`Unhandled command: ${JSON.stringify(unhandled)}`);
      }
    }
  }

  private async register(
    guestName: string | undefined,
    event: TextMessageReceived,
  ): Promise<string> {
    if (guestName) {
      return this.registrationReply(await this.registerGuest(guestName, event));
    }

    // 檢查完 null，TypeScript 會把 userId 收窄成 string
    const { userId } = event;
    if (userId === null) {
      return MISSING_USER_ID_REPLY;
    }

    return this.registrationReply(await this.registerMember(userId, event));
  }

  /** 打球日（YYYY/MM/DD）加上依報名順序編號的名單 */
  private formatRoster(playDate: string, names: string[]): string {
    return [
      playDate.replaceAll('-', '/'),
      ...names.map((name, index) => `${index + 1}. ${name}`),
    ].join('\n');
  }

  private registrationReply(outcome: RegistrationOutcome): string {
    const roster = this.formatRoster(outcome.playDate, outcome.roster);

    if (outcome.status === 'already-registered') {
      return `${outcome.playerName} 已經在名單上囉！\n${roster}`;
    }

    return roster;
  }

  private async registerGuest(
    guestName: string,
    event: TextMessageReceived,
  ): Promise<RegistrationOutcome> {
    return await this.attendance.registerGuest({
      groupId: event.groupId,
      guestName,
      now: event.occurredAt,
    });
  }

  private async registerMember(
    userId: string,
    event: TextMessageReceived,
  ): Promise<RegistrationOutcome> {
    const displayName =
      (await this.attendance.findMemberName(event.groupId, userId)) ??
      (await this.profiles.fetchDisplayName(event.groupId, userId));

    return await this.attendance.registerSelf({
      groupId: event.groupId,
      lineUserId: userId,
      displayName,
      now: event.occurredAt,
    });
  }

  private async cancel(
    guestName: string | undefined,
    event: TextMessageReceived,
  ): Promise<string> {
    if (guestName) {
      return this.cancellationReply(await this.cancelGuest(guestName, event));
    }

    // 檢查完 null，TypeScript 會把 userId 收窄成 string
    const { userId } = event;
    if (userId === null) {
      return MISSING_USER_ID_REPLY;
    }

    return this.cancellationReply(await this.cancelMember(userId, event));
  }

  private async cancelGuest(
    guestName: string,
    event: TextMessageReceived,
  ): Promise<CancellationOutcome> {
    return await this.attendance.cancelGuest({
      groupId: event.groupId,
      guestName,
      now: event.occurredAt,
    });
  }

  private async cancelMember(
    userId: string,
    event: TextMessageReceived,
  ): Promise<CancellationOutcome> {
    return await this.attendance.cancelSelf({
      groupId: event.groupId,
      lineUserId: userId,
      now: event.occurredAt,
    });
  }

  private cancellationReply(outcome: CancellationOutcome): string {
    const roster = this.formatRoster(outcome.playDate, outcome.roster);

    if (outcome.status === 'not-registered') {
      // 本人取消且找不到 Player 時 attendance 不知道名字（playerName 是 null）
      const who = outcome.playerName ? `${outcome.playerName} ` : '你';
      return `${who}不在名單上！\n${roster}`;
    }

    return roster;
  }

  // TODO: 呼叫 group context 的 use case 記錄群組
  private async onBotJoined(event: BotJoinedGroup): Promise<void> {
    await this.sender.reply(event.replyToken, JOIN_GREETING);
  }

  // TODO: 呼叫 group context 的 use case；leave 沒有 replyToken，不能回覆
  private async onBotLeft(_event: BotLeftGroup): Promise<void> {}
}

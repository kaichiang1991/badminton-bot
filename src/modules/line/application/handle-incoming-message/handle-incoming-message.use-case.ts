import { Injectable } from '@nestjs/common';
import type { UseCase } from '../../../../shared/application/index.js';
import type {
  BotJoinedGroup,
  BotLeftGroup,
  InboundEvent,
  TextMessageReceived,
} from '../inbound-event.js';
import { MessageSender } from '../ports/message-sender.js';
import { ProcessedEventStore } from '../ports/processed-event-store.js';
import { MessageInterpreter } from '../ports/message-interpreter.js';
import {
  AttendanceRegistrar,
  CancellationOutcome,
  RegistrationOutcome,
} from '../ports/attendance-registrar.js';
import { MemberProfileFetcher } from '../ports/member-profile-fetcher.js';
import type { LineCommand } from '../line-command.js';
import {
  SeasonManager,
  SeasonMembersAddingOutcome,
} from '../ports/season-manager.js';

export const JOIN_GREETING =
  '大家好，我是羽球 bot 🏸' +
  '\n固定週三打球' +
  '\n自己報名請輸入+1' +
  '\n幫別人報名請輸入+1 名字' +
  '\n' +
  '\n自己請假請輸入-1 / 請假' +
  '\n幫別人請假請輸入-1 名字';

export const MISSING_USER_ID_REPLY = '讀不到你的 LINE 帳號，請先加我為好友';

/** 斜線指令參數不對時回的用法；新增斜線指令時這裡沒補會編譯失敗 */
export const USAGE_REPLIES: Record<
  Extract<LineCommand, { type: 'invalid-usage' }>['command'],
  string
> = {
  season: '用法：/season 起始日 次數（1～30）\n例如：/season 2026/12/2 12',
  add: '用法：/add @成員（可以一次多人）\n' + '例如：/add @小明 @小華',
};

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
    private readonly seasonManager: SeasonManager,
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
    const command = this.messageInterpreter.interpret(
      event.text,
      event.mentionedUserIds,
    );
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
    // 沒有 name 代表本人報名 / 取消；有 name 是代報
    switch (command.type) {
      case 'register':
        return this.register(command.name, event);
      case 'cancel':
        return this.cancel(command.name, event);
      case 'ping':
        return 'pong';
      case 'open-season':
        return this.openSeason(command.startDate, command.count, event);
      case 'add-season-members':
        return this.addSeasonMembers(command.mentionedUserIds, event);
      case 'invalid-usage':
        return USAGE_REPLIES[command.command];
      default: {
        const unhandled: never = command;
        throw new Error(`Unhandled command: ${JSON.stringify(unhandled)}`);
      }
    }
  }
  async addSeasonMembers(
    mentionedUserIds: string[],
    event: TextMessageReceived,
  ) {
    const members = await Promise.all(
      mentionedUserIds.map(async (userId) => {
        const displayName =
          (await this.attendance.findPlayerName(event.groupId, userId)) ??
          (await this.profiles.fetchDisplayName(event.groupId, userId));
        return { lineUserId: userId, displayName };
      }),
    );
    const result = await this.seasonManager.addMembers({
      groupId: event.groupId,
      members,
      now: event.occurredAt,
    });

    return this.addSeasonMembersReply(result);
  }

  private async register(
    name: string | undefined,
    event: TextMessageReceived,
  ): Promise<string> {
    if (name) {
      return this.registrationReply(await this.registerProxy(name, event));
    }

    // 檢查完 null，TypeScript 會把 userId 收窄成 string
    const { userId } = event;
    if (userId === null) {
      return MISSING_USER_ID_REPLY;
    }

    return this.registrationReply(await this.registerSelf(userId, event));
  }

  /** 打球日（YYYY/MM/DD）加上依報名順序編號的名單 */
  private formatRoster(playDate: string, names: string[]): string {
    return [
      this.formatPlayDate(playDate),
      ...names.map((name, index) => `${index + 1}. ${name}`),
    ].join('\n');
  }

  private formatPlayDate(playDate: string) {
    return playDate.replaceAll('-', '/');
  }

  private registrationReply(outcome: RegistrationOutcome): string {
    if (outcome.status === 'paused') {
      return this.pauseReply(outcome.playDate);
    }

    const roster = this.formatRoster(outcome.playDate, outcome.roster);

    if (outcome.status === 'already-registered') {
      return `${outcome.playerName} 已經在名單上囉！\n${roster}`;
    }

    return roster;
  }

  private async registerProxy(
    name: string,
    event: TextMessageReceived,
  ): Promise<RegistrationOutcome> {
    return await this.attendance.registerProxy({
      groupId: event.groupId,
      name,
      now: event.occurredAt,
    });
  }

  private async registerSelf(
    userId: string,
    event: TextMessageReceived,
  ): Promise<RegistrationOutcome> {
    const displayName =
      (await this.attendance.findPlayerName(event.groupId, userId)) ??
      (await this.profiles.fetchDisplayName(event.groupId, userId));

    return await this.attendance.registerSelf({
      groupId: event.groupId,
      lineUserId: userId,
      displayName,
      now: event.occurredAt,
    });
  }

  private async cancel(
    name: string | undefined,
    event: TextMessageReceived,
  ): Promise<string> {
    if (name) {
      return this.cancellationReply(await this.cancelProxy(name, event));
    }

    // 檢查完 null，TypeScript 會把 userId 收窄成 string
    const { userId } = event;
    if (userId === null) {
      return MISSING_USER_ID_REPLY;
    }

    return this.cancellationReply(await this.cancelSelf(userId, event));
  }

  private async cancelProxy(
    name: string,
    event: TextMessageReceived,
  ): Promise<CancellationOutcome> {
    return await this.attendance.cancelProxy({
      groupId: event.groupId,
      name,
      now: event.occurredAt,
    });
  }

  private async cancelSelf(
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
    if (outcome.status === 'paused') {
      return this.pauseReply(outcome.playDate);
    }

    const roster = this.formatRoster(outcome.playDate, outcome.roster);

    if (outcome.status === 'not-registered') {
      // 本人取消且找不到 Player 時 attendance 不知道名字（playerName 是 null）
      const who = outcome.playerName ? `${outcome.playerName} ` : '你';
      return `${who}不在名單上！\n${roster}`;
    }

    return roster;
  }

  private pauseReply(playDate: string) {
    return `${this.formatPlayDate(playDate)} 這週暫停`;
  }

  private async openSeason(
    startDate: string,
    count: number,
    event: TextMessageReceived,
  ): Promise<string> {
    const outcome = await this.seasonManager.openSeason({
      groupId: event.groupId,
      startDate,
      count,
      now: event.occurredAt,
    });

    switch (outcome.status) {
      case 'opened':
        // 第一場與次數用開出來的結果，不是指令的參數：起始日不是打球日時第一場會往後移
        return `季租已開\n${this.formatPlayDate(outcome.firstDate)}開始，共${outcome.count}週`;
      case 'season-exists':
        return '當前季租未結束';
    }
  }

  private addSeasonMembersReply(result: SeasonMembersAddingOutcome): string {
    if (result.status === 'no-season') {
      return '目前沒有季租，請先用 /season 開季';
    }

    const addedMembers = this.resolveAddedMembers(result);
    const alreadyMembers = this.resolveAlreadyMembers(result);

    return [addedMembers, alreadyMembers].filter(Boolean).join('\n');
  }

  // TODO: 呼叫 group context 的 use case 記錄群組
  private async onBotJoined(event: BotJoinedGroup): Promise<void> {
    await this.sender.reply(event.replyToken, JOIN_GREETING);
  }
  // TODO: 呼叫 group context 的 use case；leave 沒有 replyToken，不能回覆
  private async onBotLeft(_event: BotLeftGroup): Promise<void> {}

  private resolveAddedMembers(
    result: Extract<SeasonMembersAddingOutcome, { status: 'added' }>,
  ): string | null {
    if (!result.added.length) {
      return null;
    }

    return `已加入季租：${result.added.join('、')}`;
  }

  private resolveAlreadyMembers(
    result: Extract<SeasonMembersAddingOutcome, { status: 'added' }>,
  ): string | null {
    if (!result.alreadyMembers.length) {
      return null;
    }

    return `已經是成員：${result.alreadyMembers.join('、')}`;
  }
}

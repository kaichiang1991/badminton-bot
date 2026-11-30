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
  RosterEntry,
} from '../ports/attendance-registrar.js';
import { MemberProfileFetcher } from '../ports/member-profile-fetcher.js';
import type { LineCommand } from '../line-command.js';
import {
  GetSeasonDetailOutcome,
  SeasonManager,
  SeasonMembersAddingOutcome,
  SeasonPausingOutcome,
  SeasonResumingOutcome,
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

/** 季外不能 `/add`、`/pause`、`/resume` */
export const NO_SEASON_REPLY = '目前沒有季租，請先用 /season 開季';

/** 斜線指令參數不對時回的用法；新增斜線指令時這裡沒補會編譯失敗 */
export const USAGE_REPLIES: Record<
  Extract<LineCommand, { type: 'invalid-usage' }>['command'],
  string
> = {
  season: '用法：/season 起始日 次數（1～30）\n例如：/season 2026/12/2 12',
  add: '用法：/add @成員（可以一次多人）\n' + '例如：/add @小明 @小華',
  pause: '用法：/pause 或 /pause 日期\n例如：/pause 2026/12/30',
  resume: '用法：/resume 或 /resume 日期\n例如：/resume 2026/12/30',
  detail: '用法：/detail',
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
      case 'pause':
        return this.pauseSession(command.date, event);
      case 'resume':
        return this.resumeSession(command.date, event);
      case 'show-season':
        return this.showSeasonDetail(event);
      case 'invalid-usage':
        return USAGE_REPLIES[command.command];
      default: {
        const unhandled: never = command;
        throw new Error(`Unhandled command: ${JSON.stringify(unhandled)}`);
      }
    }
  }
  /**
   * `/add`：逐人查名字後加入季租。
   * 跟本人 `+1` 不同，查不到 LINE profile（已退群等）只略過那個人，其他人照加。
   */
  private async addSeasonMembers(
    mentionedUserIds: string[],
    event: TextMessageReceived,
  ): Promise<string> {
    const lookups = await Promise.all(
      mentionedUserIds.map(async (userId) => ({
        lineUserId: userId,
        displayName: await this.findDisplayName(userId, event),
      })),
    );

    // filter 收窄不了物件裡的欄位，用 flatMap 讓 displayName 變成 string
    const members = lookups.flatMap(({ lineUserId, displayName }) =>
      displayName === null ? [] : [{ lineUserId, displayName }],
    );
    const notFoundCount = lookups.length - members.length;

    // 一個人都查不到就不用問 attendance
    if (members.length === 0) {
      return this.resolveNotFound(notFoundCount) ?? USAGE_REPLIES.add;
    }

    const result = await this.seasonManager.addMembers({
      groupId: event.groupId,
      members,
      now: event.occurredAt,
    });

    return this.addSeasonMembersReply(result, notFoundCount);
  }

  /**
   * 已有 Player 用存起來的名字，沒有才打 LINE profile API；API 失敗回 null。
   * 只接 profile API 的失敗：查 Player 失敗是我們自己的問題，照樣往外丟。
   */
  private async findDisplayName(
    userId: string,
    event: TextMessageReceived,
  ): Promise<string | null> {
    const storedName = await this.attendance.findPlayerName(
      event.groupId,
      userId,
    );
    if (storedName !== null) {
      return storedName;
    }

    try {
      return await this.profiles.fetchDisplayName(event.groupId, userId);
    } catch {
      return null;
    }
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

  /**
   * 打球日（YYYY/MM/DD）加上依報名順序編號的名單，臨打的人後面標（臨打）；
   * 有季租成員請假時，空一行後列出他們
   */
  private formatRoster(
    playDate: string,
    roster: RosterEntry[],
    absentees: string[],
  ): string {
    const lines = [
      this.formatPlayDate(playDate),
      ...roster.map(
        ({ name, walkIn }, index) =>
          `${index + 1}. ${name}${walkIn ? '（臨打）' : ''}`,
      ),
    ];
    if (absentees.length > 0) {
      lines.push('', `請假：${absentees.join(', ')}`);
    }
    return lines.join('\n');
  }

  private formatPlayDate(playDate: string) {
    return playDate.replaceAll('-', '/');
  }

  private registrationReply(outcome: RegistrationOutcome): string {
    if (outcome.status === 'paused') {
      return this.pauseReply(outcome.playDate);
    }

    const roster = this.formatRoster(
      outcome.playDate,
      outcome.roster,
      outcome.absentees,
    );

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

    const roster = this.formatRoster(
      outcome.playDate,
      outcome.roster,
      outcome.absentees,
    );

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

  /** `/pause`：沒有 `date` 是暫停目前場次那週。不需要 userId，群組裡任何人都能下 */
  private async pauseSession(
    date: string | undefined,
    event: TextMessageReceived,
  ): Promise<string> {
    const outcome = await this.seasonManager.pauseSession({
      groupId: event.groupId,
      date: date ?? null,
      now: event.occurredAt,
    });

    return this.pauseSessionReply(outcome);
  }

  private pauseSessionReply(outcome: SeasonPausingOutcome): string {
    switch (outcome.status) {
      case 'paused':
        // 暫停的週不算次數，所以順便告訴大家最後一場延到哪一天
        return (
          `已暫停 ${this.formatPlayDate(outcome.playDate)}` +
          `\n最後一場順延到 ${this.formatPlayDate(outcome.lastDate)}`
        );
      case 'no-season':
        return NO_SEASON_REPLY;
      case 'not-a-play-day':
        return this.notPlayDayReply(outcome.date);
      case 'already-paused':
        return `${this.formatPlayDate(outcome.playDate)} 已經暫停了`;
      case 'outside-season':
        return `${this.formatPlayDate(outcome.playDate)} 不在這一季的期間內`;
      case 'already-played':
        return `${this.formatPlayDate(outcome.playDate)} 已經打過了，不能暫停`;
    }
  }

  /** `/pause`、`/resume` 指定的日期不是打球日 */
  private notPlayDayReply(date: string): string {
    return `${this.formatPlayDate(date)} 不是打球日`;
  }

  /** `/resume`：參數跟 `/pause` 一樣，沒有 `date` 是恢復目前場次那週 */
  private async resumeSession(
    date: string | undefined,
    event: TextMessageReceived,
  ): Promise<string> {
    const outcome = await this.seasonManager.resumeSession({
      groupId: event.groupId,
      date: date ?? null,
      now: event.occurredAt,
    });

    return this.resumeSessionReply(outcome);
  }

  private resumeSessionReply(outcome: SeasonResumingOutcome): string {
    switch (outcome.status) {
      case 'resumed':
        // 那週重新算次數，最後一場往前移回來
        return (
          `已恢復 ${this.formatPlayDate(outcome.playDate)}` +
          `\n最後一場提前到 ${this.formatPlayDate(outcome.lastDate)}`
        );
      case 'no-season':
        return NO_SEASON_REPLY;
      case 'not-a-play-day':
        return this.notPlayDayReply(outcome.date);
      case 'not-paused':
        return `${this.formatPlayDate(outcome.playDate)} 沒有暫停`;
      case 'already-played':
        return `${this.formatPlayDate(outcome.playDate)} 已經過了，不能恢復`;
    }
  }

  /** 三種人各一行（加入的、已是成員的、查不到的），沒有的那一行不顯示 */
  private addSeasonMembersReply(
    result: SeasonMembersAddingOutcome,
    notFoundCount: number,
  ): string {
    if (result.status === 'no-season') {
      return NO_SEASON_REPLY;
    }

    const addedMembers = this.resolveAddedMembers(result);
    const alreadyMembers = this.resolveAlreadyMembers(result);

    const notFound = this.resolveNotFound(notFoundCount);

    return [addedMembers, alreadyMembers, notFound].filter(Boolean).join('\n');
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

  /** 查不到 profile 的人手上只有 userId，沒有名字可以列，只回人數 */
  private resolveNotFound(count: number): string | null {
    if (count === 0) {
      return null;
    }

    return `查不到資料：${count} 人`;
  }

  private async showSeasonDetail(event: TextMessageReceived): Promise<string> {
    const outcome = await this.seasonManager.showSeasonDetail({
      groupId: event.groupId,
      now: event.occurredAt,
    });
    return this.showSeasonDetailReply(outcome);
  }

  private showSeasonDetailReply(outcome: GetSeasonDetailOutcome): string {
    if (outcome.status === 'no-season') {
      return '目前沒有季租，請先用 /season 開季';
    }

    const resolvePauseDates = () => {
      if (outcome.pausedDates.length === 0) {
        return '';
      }
      return `\n暫停：${outcome.pausedDates.map((date) => this.formatPlayDate(date)).join('、')}`;
    };

    const resolveMembers = () => {
      if (!outcome.members.length) {
        return '\n成員：尚無，用 /add 加入';
      }
      return `\n成員（${outcome.members.length}）：${outcome.members.join('、')}`;
    };

    return (
      `本季：${this.formatPlayDate(outcome.startDate)} ～ ${this.formatPlayDate(outcome.lastDate)}` +
      `\n剩 ${outcome.remainingCount} 次` +
      resolvePauseDates() +
      resolveMembers()
    );
  }
}

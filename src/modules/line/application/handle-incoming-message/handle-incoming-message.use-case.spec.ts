import {
  HandleIncomingMessageUseCase,
  JOIN_GREETING,
} from './handle-incoming-message.use-case.js';
import type { InboundEvent, TextMessageReceived } from '../inbound-event.js';
import type { LineCommand } from '../line-command.js';
import {
  AttendanceRegistrar,
  type CancellationOutcome,
  type RegistrationOutcome,
} from '../ports/attendance-registrar.js';
import { MemberProfileFetcher } from '../ports/member-profile-fetcher.js';
import { MessageInterpreter } from '../ports/message-interpreter.js';
import { MessageSender } from '../ports/message-sender.js';
import { ProcessedEventStore } from '../ports/processed-event-store.js';
import {
  SeasonManager,
  type GetSeasonDetailOutcome,
  type SeasonMembersAddingOutcome,
  type SeasonOpeningOutcome,
  type SeasonPausingOutcome,
  type SeasonResumingOutcome,
} from '../ports/season-manager.js';

class FakeProcessedEventStore extends ProcessedEventStore {
  readonly seen = new Set<string>();

  markIfNew(eventId: string): Promise<boolean> {
    if (this.seen.has(eventId)) {
      return Promise.resolve(false);
    }
    this.seen.add(eventId);
    return Promise.resolve(true);
  }
}

class FakeMessageSender extends MessageSender {
  readonly replies: { replyToken: string; text: string }[] = [];

  reply(replyToken: string, text: string): Promise<void> {
    this.replies.push({ replyToken, text });
    return Promise.resolve();
  }
}

/** 只認得事先登記的文字，其他都當成不是指令（null）。 */
class FakeMessageInterpreter extends MessageInterpreter {
  /** 每次被呼叫時收到的參數，用來驗證 mention 有傳進來 */
  readonly calls: { text: string; mentionedUserIds: string[] }[] = [];

  constructor(private readonly commands: Record<string, LineCommand> = {}) {
    super();
  }

  interpret(text: string, mentionedUserIds: string[]): LineCommand | null {
    this.calls.push({ text, mentionedUserIds });
    return this.commands[text] ?? null;
  }
}

/** 暫停週的結果沒有名字與名單，報名和取消的形狀一樣 */
const PAUSED_OUTCOME = {
  status: 'paused',
  playDate: '2026-11-25',
  roster: [],
} satisfies RegistrationOutcome & CancellationOutcome;

/** 報名結果固定用傳入的名字、第 1 位；storedName / status 可以在測試裡改。 */
class FakeAttendanceRegistrar extends AttendanceRegistrar {
  storedName: string | null = null;
  status: RegistrationOutcome['status'] = 'registered';
  readonly selfCalls: {
    groupId: string;
    lineUserId: string;
    displayName: string;
    now: Date;
  }[] = [];
  position = 1;
  /** 沒設定時，名單只有這次報名的人 */
  roster: string[] | null = null;
  /** 名單上要標成臨打的名字 */
  walkIns: string[] = [];
  /** 這週請假的季租成員 */
  absentees: string[] = [];

  private rosterOf(fallback: string[]) {
    return {
      roster: (this.roster ?? fallback).map((name) => ({
        name,
        walkIn: this.walkIns.includes(name),
      })),
      absentees: this.absentees,
    };
  }
  readonly proxyCalls: { groupId: string; name: string; now: Date }[] = [];

  /** 個別 LINE 帳號已存的名字（`/add` 一次查多人用）；沒列到的人用 storedName */
  storedNames: Record<string, string> = {};

  findPlayerName(_groupId: string, lineUserId: string): Promise<string | null> {
    return Promise.resolve(this.storedNames[lineUserId] ?? this.storedName);
  }

  registerSelf(p: {
    groupId: string;
    lineUserId: string;
    displayName: string;
    now: Date;
  }): Promise<RegistrationOutcome> {
    this.selfCalls.push(p);
    if (this.status === 'paused') {
      return Promise.resolve(PAUSED_OUTCOME);
    }
    return Promise.resolve({
      status: this.status,
      playerName: p.displayName,
      position: this.position,
      playDate: '2026-11-25',
      ...this.rosterOf([p.displayName]),
    });
  }

  registerProxy(p: {
    groupId: string;
    name: string;
    now: Date;
  }): Promise<RegistrationOutcome> {
    this.proxyCalls.push(p);
    if (this.status === 'paused') {
      return Promise.resolve(PAUSED_OUTCOME);
    }
    return Promise.resolve({
      status: this.status,
      playerName: p.name,
      position: this.position,
      playDate: '2026-11-25',
      ...this.rosterOf([p.name]),
    });
  }

  /** 取消結果；本人取消時 storedName 是 null 代表找不到 Player，一律 not-registered */
  cancelStatus: CancellationOutcome['status'] = 'canceled';
  readonly cancelSelfCalls: {
    groupId: string;
    lineUserId: string;
    now: Date;
  }[] = [];
  readonly cancelProxyCalls: {
    groupId: string;
    name: string;
    now: Date;
  }[] = [];

  cancelSelf(p: {
    groupId: string;
    lineUserId: string;
    now: Date;
  }): Promise<CancellationOutcome> {
    this.cancelSelfCalls.push(p);
    // 暫停週不查 Player，所以要排在 storedName 的判斷前面
    if (this.cancelStatus === 'paused') {
      return Promise.resolve(PAUSED_OUTCOME);
    }
    return Promise.resolve({
      status: this.storedName === null ? 'not-registered' : this.cancelStatus,
      playerName: this.storedName,
      playDate: '2026-11-25',
      ...this.rosterOf([]),
    });
  }

  cancelProxy(p: {
    groupId: string;
    name: string;
    now: Date;
  }): Promise<CancellationOutcome> {
    this.cancelProxyCalls.push(p);
    if (this.cancelStatus === 'paused') {
      return Promise.resolve(PAUSED_OUTCOME);
    }
    return Promise.resolve({
      status: this.cancelStatus,
      playerName: p.name,
      playDate: '2026-11-25',
      ...this.rosterOf([]),
    });
  }
}

class FakeMemberProfileFetcher extends MemberProfileFetcher {
  displayName = 'LINE 名字';
  /** 個別 LINE 帳號的名字（`/add` 一次查多人用）；沒列到的人用 displayName */
  displayNames: Record<string, string> = {};
  /** 這些人的 profile 查不到（已退群等），fetchDisplayName 會 reject */
  readonly failingUserIds = new Set<string>();
  readonly calls: { groupId: string; userId: string }[] = [];

  fetchDisplayName(groupId: string, userId: string): Promise<string> {
    this.calls.push({ groupId, userId });
    if (this.failingUserIds.has(userId)) {
      return Promise.reject(new Error(`LINE profile not found: ${userId}`));
    }
    return Promise.resolve(this.displayNames[userId] ?? this.displayName);
  }
}

/** 開季結果預設是成功，第一場用傳入的起始日；outcome 可以在測試裡改。 */
class FakeSeasonManager extends SeasonManager {
  outcome: SeasonOpeningOutcome | null = null;
  readonly openCalls: {
    groupId: string;
    startDate: string;
    count: number;
    now: Date;
  }[] = [];

  openSeason(p: {
    groupId: string;
    startDate: string;
    count: number;
    now: Date;
  }): Promise<SeasonOpeningOutcome> {
    this.openCalls.push(p);
    return Promise.resolve(
      this.outcome ?? {
        status: 'opened',
        firstDate: p.startDate,
        count: p.count,
      },
    );
  }

  /** `/add` 的結果；沒設定就是全部加入成功 */
  addingOutcome: SeasonMembersAddingOutcome | null = null;
  readonly addCalls: {
    groupId: string;
    members: { lineUserId: string; displayName: string }[];
    now: Date;
  }[] = [];

  addMembers(p: {
    groupId: string;
    members: { lineUserId: string; displayName: string }[];
    now: Date;
  }): Promise<SeasonMembersAddingOutcome> {
    this.addCalls.push(p);
    return Promise.resolve(
      this.addingOutcome ?? {
        status: 'added',
        added: p.members.map((member) => member.displayName),
        alreadyMembers: [],
      },
    );
  }

  /** `/pause` 的結果；沒設定就是暫停成功（沒給日期時用 2026-11-25） */
  pausingOutcome: SeasonPausingOutcome | null = null;
  readonly pauseCalls: { groupId: string; date: string | null; now: Date }[] =
    [];

  pauseSession(p: {
    groupId: string;
    date: string | null;
    now: Date;
  }): Promise<SeasonPausingOutcome> {
    this.pauseCalls.push(p);
    return Promise.resolve(
      this.pausingOutcome ?? {
        status: 'paused',
        playDate: p.date ?? '2026-11-25',
        lastDate: '2027-02-24',
      },
    );
  }

  /** `/resume` 的結果；沒設定就是恢復成功（沒給日期時用 2026-11-25） */
  resumingOutcome: SeasonResumingOutcome | null = null;
  readonly resumeCalls: { groupId: string; date: string | null; now: Date }[] =
    [];

  resumeSession(p: {
    groupId: string;
    date: string | null;
    now: Date;
  }): Promise<SeasonResumingOutcome> {
    this.resumeCalls.push(p);
    return Promise.resolve(
      this.resumingOutcome ?? {
        status: 'resumed',
        playDate: p.date ?? '2026-11-25',
        lastDate: '2027-02-17',
      },
    );
  }

  /** `/detail` 的結果；沒設定就是有暫停、有成員的季 */
  detailOutcome: GetSeasonDetailOutcome | null = null;
  readonly detailCalls: { groupId: string; now: Date }[] = [];

  showSeasonDetail(p: {
    groupId: string;
    now: Date;
  }): Promise<GetSeasonDetailOutcome> {
    this.detailCalls.push(p);
    return Promise.resolve(
      this.detailOutcome ?? {
        status: 'found',
        startDate: '2026-12-02',
        lastDate: '2027-02-24',
        pausedDates: ['2026-12-30'],
        remainingCount: 12,
        members: ['阿華', '小明'],
      },
    );
  }
}

const base = {
  eventId: 'EVT1',
  isRedelivery: false,
  occurredAt: new Date('2026-11-24T12:00:00Z'),
  groupId: 'C123',
};

function text(
  value: string,
  overrides: Partial<TextMessageReceived> = {},
): InboundEvent {
  return {
    ...base,
    kind: 'text-message',
    replyToken: 'RT1',
    userId: 'U456',
    text: value,
    mentionedUserIds: [],
    ...overrides,
  };
}

describe('HandleIncomingMessageUseCase', () => {
  let store: FakeProcessedEventStore;
  let sender: FakeMessageSender;
  let interpreter: FakeMessageInterpreter;
  let attendance: FakeAttendanceRegistrar;
  let profiles: FakeMemberProfileFetcher;
  let seasons: FakeSeasonManager;
  let useCase: HandleIncomingMessageUseCase;

  beforeEach(() => {
    attendance = new FakeAttendanceRegistrar();
    profiles = new FakeMemberProfileFetcher();
    seasons = new FakeSeasonManager();
    store = new FakeProcessedEventStore();
    sender = new FakeMessageSender();
    interpreter = new FakeMessageInterpreter({
      '+1 Kai': { type: 'register', name: 'Kai' },
      '-1 Kai': { type: 'cancel', name: 'Kai' },
      '+1': { type: 'register' },
      '-1': { type: 'cancel' },
      ping: { type: 'ping' },
      '/season abc': { type: 'invalid-usage', command: 'season' },
      '/add': { type: 'invalid-usage', command: 'add' },
      '/pause abc': { type: 'invalid-usage', command: 'pause' },
      '/pause': { type: 'pause' },
      '/resume abc': { type: 'invalid-usage', command: 'resume' },
      '/resume': { type: 'resume' },
      '/resume 2026/12/30': { type: 'resume', date: '2026-12-30' },
      '/detail': { type: 'show-season' },
      '/detail abc': { type: 'invalid-usage', command: 'detail' },
      '/pause 2026/12/30': { type: 'pause', date: '2026-12-30' },
      '/add @Kai @Amy': {
        type: 'add-season-members',
        mentionedUserIds: ['U1', 'U2'],
      },
      '/season 2026/12/2 12': {
        type: 'open-season',
        startDate: '2026-12-02',
        count: 12,
      },
    });
    useCase = new HandleIncomingMessageUseCase(
      store,
      sender,
      interpreter,
      attendance,
      profiles,
      seasons,
    );
  });

  it('replies once with the name when registering', async () => {
    await useCase.execute(text('+1 Kai'));
    expect(sender.replies).toHaveLength(1);
    expect(sender.replies[0]?.text).toContain('Kai');
  });

  it('replies once with the name when canceling', async () => {
    await useCase.execute(text('-1 Kai'));
    expect(sender.replies).toHaveLength(1);
    expect(sender.replies[0]?.text).not.toContain('Kai');
  });

  it.each(['+1', '-1'])(
    'replies without "undefined" when %s has no name',
    async (value) => {
      await useCase.execute(text(value));
      expect(sender.replies).toHaveLength(1);
      expect(sender.replies[0]?.text).not.toContain('undefined');
      expect(sender.replies[0]?.text).not.toContain('null');
    },
  );

  it('replies pong exactly once to ping', async () => {
    await useCase.execute(text('ping'));
    expect(sender.replies).toEqual([{ replyToken: 'RT1', text: 'pong' }]);
  });

  it('ignores ordinary chat', async () => {
    await useCase.execute(text('明天天氣如何'));
    expect(sender.replies).toEqual([]);
  });

  it('greets the group when the bot joins', async () => {
    await useCase.execute({ ...base, kind: 'bot-joined', replyToken: 'RT2' });
    expect(sender.replies).toEqual([
      { replyToken: 'RT2', text: JOIN_GREETING },
    ]);
  });

  it('does not reply when the bot leaves', async () => {
    await useCase.execute({ ...base, kind: 'bot-left' });
    expect(sender.replies).toEqual([]);
  });

  it('handles the same eventId only once', async () => {
    await useCase.execute(text('ping'));
    await useCase.execute(
      text('ping', { isRedelivery: true, replyToken: 'RT9' }),
    );
    expect(sender.replies).toEqual([{ replyToken: 'RT1', text: 'pong' }]);
  });

  it('marks ignored events as processed too', async () => {
    await useCase.execute(text('hello'));
    expect(store.seen.has('EVT1')).toBe(true);
  });

  it('does not retry an event whose reply failed', async () => {
    const failing = new FakeMessageSender();
    failing.reply = () => Promise.reject(new Error('LINE down'));
    useCase = new HandleIncomingMessageUseCase(
      store,
      failing,
      interpreter,
      attendance,
      profiles,
      seasons,
    );

    await expect(useCase.execute(text('ping'))).rejects.toThrow('LINE down');

    useCase = new HandleIncomingMessageUseCase(
      store,
      sender,
      interpreter,
      attendance,
      profiles,
      seasons,
    );
    await useCase.execute(text('ping'));
    expect(sender.replies).toEqual([]);
  });

  describe('invalid usage of a slash command', () => {
    it('replies with the usage of that command', async () => {
      await useCase.execute(text('/season abc'));

      expect(sender.replies).toEqual([
        {
          replyToken: 'RT1',
          text: '用法：/season 起始日 次數（1～30）\n例如：/season 2026/12/2 12',
        },
      ]);
    });

    it('does not touch attendance', async () => {
      await useCase.execute(text('/season abc'));

      expect(attendance.selfCalls).toEqual([]);
      expect(attendance.proxyCalls).toEqual([]);
      expect(attendance.cancelSelfCalls).toEqual([]);
      expect(attendance.cancelProxyCalls).toEqual([]);
    });

    it('does not open a season', async () => {
      await useCase.execute(text('/season abc'));

      expect(seasons.openCalls).toEqual([]);
    });

    it('replies with the usage of `/add`', async () => {
      await useCase.execute(text('/add'));

      expect(sender.replies).toEqual([
        {
          replyToken: 'RT1',
          text: '用法：/add @成員（可以一次多人）\n例如：/add @小明 @小華',
        },
      ]);
    });

    it('does not add season members', async () => {
      await useCase.execute(text('/add'));

      expect(seasons.addCalls).toEqual([]);
      expect(profiles.calls).toEqual([]);
    });

    it('replies with the usage of `/pause` without pausing', async () => {
      await useCase.execute(text('/pause abc'));

      expect(sender.replies).toEqual([
        {
          replyToken: 'RT1',
          text: '用法：/pause 或 /pause 日期\n例如：/pause 2026/12/30',
        },
      ]);
      expect(seasons.pauseCalls).toEqual([]);
    });
  });

  describe('show season detail', () => {
    const replyText = () => sender.replies[0]?.text;

    it('replies with the usage of `/detail` without looking up the season', async () => {
      await useCase.execute(text('/detail abc'));

      expect(sender.replies).toEqual([
        { replyToken: 'RT1', text: '用法：/detail' },
      ]);
      expect(seasons.detailCalls).toEqual([]);
    });

    it('looks up the season of the group at the event time', async () => {
      await useCase.execute(text('/detail'));

      expect(seasons.detailCalls).toEqual([
        { groupId: 'C123', now: base.occurredAt },
      ]);
    });

    it('replies with the period, the remaining count, the paused dates and the members', async () => {
      await useCase.execute(text('/detail'));

      expect(sender.replies).toEqual([
        {
          replyToken: 'RT1',
          text:
            '本季：2026/12/02 ～ 2027/02/24' +
            '\n剩 12 次' +
            '\n暫停：2026/12/30' +
            '\n成員（2）：阿華、小明',
        },
      ]);
    });

    it('lists several paused dates in the given order', async () => {
      seasons.detailOutcome = {
        status: 'found',
        startDate: '2026-12-02',
        lastDate: '2027-03-03',
        pausedDates: ['2026-12-30', '2027-01-27'],
        remainingCount: 12,
        members: ['阿華'],
      };

      await useCase.execute(text('/detail'));

      expect(replyText()).toContain('\n暫停：2026/12/30、2027/01/27\n');
    });

    it('omits the paused line when nothing is paused', async () => {
      seasons.detailOutcome = {
        status: 'found',
        startDate: '2026-12-02',
        lastDate: '2027-02-17',
        pausedDates: [],
        remainingCount: 3,
        members: ['阿華'],
      };

      await useCase.execute(text('/detail'));

      expect(replyText()).toBe(
        '本季：2026/12/02 ～ 2027/02/17' + '\n剩 3 次' + '\n成員（1）：阿華',
      );
    });

    it('tells how to add members when there are none', async () => {
      seasons.detailOutcome = {
        status: 'found',
        startDate: '2026-12-02',
        lastDate: '2027-02-17',
        pausedDates: [],
        remainingCount: 12,
        members: [],
      };

      await useCase.execute(text('/detail'));

      expect(replyText()).toBe(
        '本季：2026/12/02 ～ 2027/02/17' +
          '\n剩 12 次' +
          '\n成員：尚無，用 /add 加入',
      );
    });

    it('replies with 0 remaining on the last day after it has been played', async () => {
      seasons.detailOutcome = {
        status: 'found',
        startDate: '2026-12-02',
        lastDate: '2027-02-17',
        pausedDates: [],
        remainingCount: 0,
        members: ['阿華'],
      };

      await useCase.execute(text('/detail'));

      expect(replyText()).toContain('\n剩 0 次\n');
    });

    it('replies that there is no season', async () => {
      seasons.detailOutcome = { status: 'no-season' };

      await useCase.execute(text('/detail'));

      expect(sender.replies).toEqual([
        { replyToken: 'RT1', text: '目前沒有季租，請先用 /season 開季' },
      ]);
    });

    it('still works when the sender has no userId', async () => {
      await useCase.execute(text('/detail', { userId: null }));

      expect(seasons.detailCalls).toHaveLength(1);
      expect(sender.replies).toHaveLength(1);
    });

    it('does not change the season, look up the LINE profile or touch attendance', async () => {
      await useCase.execute(text('/detail'));

      expect(seasons.openCalls).toEqual([]);
      expect(seasons.addCalls).toEqual([]);
      expect(seasons.pauseCalls).toEqual([]);
      expect(seasons.resumeCalls).toEqual([]);
      expect(profiles.calls).toEqual([]);
      expect(attendance.selfCalls).toEqual([]);
      expect(attendance.cancelSelfCalls).toEqual([]);
    });

    it('replies only once when the event is redelivered', async () => {
      await useCase.execute(text('/detail'));
      await useCase.execute(text('/detail'));

      expect(seasons.detailCalls).toHaveLength(1);
      expect(sender.replies).toHaveLength(1);
    });
  });

  describe('resume', () => {
    it('replies with the usage of `/resume` without resuming', async () => {
      await useCase.execute(text('/resume abc'));

      expect(sender.replies).toEqual([
        {
          replyToken: 'RT1',
          text: '用法：/resume 或 /resume 日期\n例如：/resume 2026/12/30',
        },
      ]);
      expect(seasons.resumeCalls).toEqual([]);
    });

    it('resumes the current session when there is no date', async () => {
      await useCase.execute(text('/resume'));

      expect(seasons.resumeCalls).toEqual([
        { groupId: 'C123', date: null, now: base.occurredAt },
      ]);
    });

    it('resumes the given date', async () => {
      await useCase.execute(text('/resume 2026/12/30'));

      expect(seasons.resumeCalls).toEqual([
        { groupId: 'C123', date: '2026-12-30', now: base.occurredAt },
      ]);
    });

    it('replies with the resumed play date and the new last play date', async () => {
      seasons.resumingOutcome = {
        status: 'resumed',
        playDate: '2026-12-30',
        lastDate: '2027-02-17',
      };

      await useCase.execute(text('/resume'));

      expect(sender.replies).toEqual([
        {
          replyToken: 'RT1',
          text: '已恢復 2026/12/30\n最後一場提前到 2027/02/17',
        },
      ]);
    });

    it.each<[SeasonResumingOutcome, string]>([
      [{ status: 'no-season' }, '目前沒有季租，請先用 /season 開季'],
      [
        { status: 'not-a-play-day', date: '2026-12-31' },
        '2026/12/31 不是打球日',
      ],
      [{ status: 'not-paused', playDate: '2026-12-30' }, '2026/12/30 沒有暫停'],
      [
        { status: 'already-played', playDate: '2026-12-30' },
        '2026/12/30 已經過了，不能恢復',
      ],
    ])('replies when the outcome is %o', async (outcome, expected) => {
      seasons.resumingOutcome = outcome;

      await useCase.execute(text('/resume 2026/12/30'));

      expect(sender.replies).toEqual([{ replyToken: 'RT1', text: expected }]);
    });

    it('still works when the sender has no userId', async () => {
      await useCase.execute(text('/resume', { userId: null }));

      expect(seasons.resumeCalls).toHaveLength(1);
      expect(sender.replies).toHaveLength(1);
    });

    it('does not pause, look up the LINE profile or touch attendance', async () => {
      await useCase.execute(text('/resume'));

      expect(seasons.pauseCalls).toEqual([]);
      expect(seasons.openCalls).toEqual([]);
      expect(seasons.addCalls).toEqual([]);
      expect(profiles.calls).toEqual([]);
      expect(attendance.selfCalls).toEqual([]);
      expect(attendance.cancelSelfCalls).toEqual([]);
    });

    it('resumes only once when the event is redelivered', async () => {
      await useCase.execute(text('/resume'));
      await useCase.execute(text('/resume'));

      expect(seasons.resumeCalls).toHaveLength(1);
    });
  });

  describe('pause', () => {
    const replyText = () => sender.replies[0]?.text;

    it('pauses the current session when there is no date', async () => {
      await useCase.execute(text('/pause'));

      expect(seasons.pauseCalls).toEqual([
        { groupId: 'C123', date: null, now: base.occurredAt },
      ]);
    });

    it('pauses the given date', async () => {
      await useCase.execute(text('/pause 2026/12/30'));

      expect(seasons.pauseCalls).toEqual([
        { groupId: 'C123', date: '2026-12-30', now: base.occurredAt },
      ]);
    });

    it('replies with the paused play date and the new last play date', async () => {
      seasons.pausingOutcome = {
        status: 'paused',
        playDate: '2026-12-30',
        lastDate: '2027-03-03',
      };

      await useCase.execute(text('/pause'));

      expect(sender.replies).toEqual([
        {
          replyToken: 'RT1',
          text: '已暫停 2026/12/30\n最後一場順延到 2027/03/03',
        },
      ]);
    });

    it('replies with the play date from the outcome, not the command', async () => {
      seasons.pausingOutcome = {
        status: 'paused',
        playDate: '2026-11-25',
        lastDate: '2027-02-24',
      };

      await useCase.execute(text('/pause 2026/12/30'));

      expect(replyText()).toBe('已暫停 2026/11/25\n最後一場順延到 2027/02/24');
    });

    it.each<[SeasonPausingOutcome, string]>([
      [{ status: 'no-season' }, '目前沒有季租，請先用 /season 開季'],
      [
        { status: 'not-a-play-day', date: '2026-12-31' },
        '2026/12/31 不是打球日',
      ],
      [
        { status: 'already-paused', playDate: '2026-12-30' },
        '2026/12/30 已經暫停了',
      ],
      [
        { status: 'outside-season', playDate: '2026-12-30' },
        '2026/12/30 不在這一季的期間內',
      ],
      [
        { status: 'already-played', playDate: '2026-12-30' },
        '2026/12/30 已經打過了，不能暫停',
      ],
    ])('replies when the outcome is %o', async (outcome, expected) => {
      seasons.pausingOutcome = outcome;

      await useCase.execute(text('/pause 2026/12/30'));

      expect(sender.replies).toEqual([{ replyToken: 'RT1', text: expected }]);
    });

    it('still works when the sender has no userId', async () => {
      await useCase.execute(text('/pause', { userId: null }));

      expect(seasons.pauseCalls).toHaveLength(1);
      expect(sender.replies).toHaveLength(1);
    });

    it('does not look up the LINE profile or touch attendance', async () => {
      await useCase.execute(text('/pause'));

      expect(profiles.calls).toEqual([]);
      expect(attendance.selfCalls).toEqual([]);
      expect(attendance.proxyCalls).toEqual([]);
      expect(attendance.cancelSelfCalls).toEqual([]);
      expect(attendance.cancelProxyCalls).toEqual([]);
      expect(seasons.openCalls).toEqual([]);
      expect(seasons.addCalls).toEqual([]);
    });

    it('pauses only once when the event is redelivered', async () => {
      await useCase.execute(text('/pause'));
      await useCase.execute(text('/pause'));

      expect(seasons.pauseCalls).toHaveLength(1);
    });
  });

  it('passes the mentioned users of the message to the interpreter', async () => {
    await useCase.execute(text('hello @Kai', { mentionedUserIds: ['U1'] }));

    expect(interpreter.calls).toEqual([
      { text: 'hello @Kai', mentionedUserIds: ['U1'] },
    ]);
  });

  describe('add season members', () => {
    /** `/add @Kai @Amy`：mention 到 U1（Kai）、U2（Amy） */
    const addEvent = (overrides: Partial<TextMessageReceived> = {}) =>
      text('/add @Kai @Amy', { mentionedUserIds: ['U1', 'U2'], ...overrides });

    const replyText = () => sender.replies[0]?.text;

    beforeEach(() => {
      profiles.displayNames = { U1: 'Kai', U2: 'Amy' };
    });

    describe('looking up names', () => {
      it('fetches the LINE display name of each mentioned user', async () => {
        await useCase.execute(addEvent());

        expect(profiles.calls).toEqual(
          expect.arrayContaining([
            { groupId: 'C123', userId: 'U1' },
            { groupId: 'C123', userId: 'U2' },
          ]),
        );
        expect(profiles.calls).toHaveLength(2);
      });

      it('adds the members with the group, the names and the event time', async () => {
        await useCase.execute(addEvent());

        expect(seasons.addCalls).toEqual([
          {
            groupId: 'C123',
            members: [
              { lineUserId: 'U1', displayName: 'Kai' },
              { lineUserId: 'U2', displayName: 'Amy' },
            ],
            now: base.occurredAt,
          },
        ]);
      });

      it('reuses the stored name of a known player without calling LINE', async () => {
        attendance.storedNames = { U1: '阿凱' };

        await useCase.execute(addEvent());

        expect(profiles.calls).toEqual([{ groupId: 'C123', userId: 'U2' }]);
        expect(seasons.addCalls[0]?.members).toEqual([
          { lineUserId: 'U1', displayName: '阿凱' },
          { lineUserId: 'U2', displayName: 'Amy' },
        ]);
      });

      it('uses the mentioned users of the command, not the sender', async () => {
        await useCase.execute(addEvent({ userId: 'U456' }));

        const added = seasons.addCalls[0]?.members.map((m) => m.lineUserId);
        expect(added).toEqual(['U1', 'U2']);
      });

      it('still works when the sender has no userId', async () => {
        await useCase.execute(addEvent({ userId: null }));

        expect(seasons.addCalls).toHaveLength(1);
        expect(sender.replies).toHaveLength(1);
      });
    });

    describe('reply', () => {
      it('lists the added members', async () => {
        await useCase.execute(addEvent());

        expect(sender.replies).toEqual([
          { replyToken: 'RT1', text: '已加入季租：Kai、Amy' },
        ]);
      });

      it('uses the names from the outcome', async () => {
        // 已有 Player 的人，attendance 回的是存起來的名字，不一定是傳進去的
        seasons.addingOutcome = {
          status: 'added',
          added: ['阿凱', '艾咪'],
          alreadyMembers: [],
        };

        await useCase.execute(addEvent());

        expect(replyText()).toBe('已加入季租：阿凱、艾咪');
      });

      it('lists the members who were already in the season separately', async () => {
        seasons.addingOutcome = {
          status: 'added',
          added: ['Amy'],
          alreadyMembers: ['Kai'],
        };

        await useCase.execute(addEvent());

        expect(replyText()).toBe('已加入季租：Amy\n已經是成員：Kai');
      });

      it('omits the added line when everyone was already a member', async () => {
        seasons.addingOutcome = {
          status: 'added',
          added: [],
          alreadyMembers: ['Kai', 'Amy'],
        };

        await useCase.execute(addEvent());

        expect(replyText()).toBe('已經是成員：Kai、Amy');
      });

      it('replies that there is no season', async () => {
        seasons.addingOutcome = { status: 'no-season' };

        await useCase.execute(addEvent());

        expect(sender.replies).toEqual([
          { replyToken: 'RT1', text: '目前沒有季租，請先用 /season 開季' },
        ]);
      });
    });

    describe('when a LINE profile lookup fails', () => {
      it('skips only that user and adds the others', async () => {
        profiles.failingUserIds.add('U1');

        await useCase.execute(addEvent());

        expect(seasons.addCalls[0]?.members).toEqual([
          { lineUserId: 'U2', displayName: 'Amy' },
        ]);
      });

      it('reports how many users could not be found', async () => {
        profiles.failingUserIds.add('U1');

        await useCase.execute(addEvent());

        expect(replyText()).toBe('已加入季租：Amy\n查不到資料：1 人');
      });

      it('lists all three kinds of users', async () => {
        profiles.failingUserIds.add('U1');
        seasons.addingOutcome = {
          status: 'added',
          added: [],
          alreadyMembers: ['Amy'],
        };

        await useCase.execute(addEvent());

        expect(replyText()).toBe('已經是成員：Amy\n查不到資料：1 人');
      });

      it('does not call attendance when nobody could be found', async () => {
        profiles.failingUserIds.add('U1').add('U2');

        await useCase.execute(addEvent());

        expect(seasons.addCalls).toEqual([]);
        expect(sender.replies).toEqual([
          { replyToken: 'RT1', text: '查不到資料：2 人' },
        ]);
      });

      it('replies only that there is no season', async () => {
        profiles.failingUserIds.add('U1');
        seasons.addingOutcome = { status: 'no-season' };

        await useCase.execute(addEvent());

        expect(replyText()).toBe('目前沒有季租，請先用 /season 開季');
      });

      it('does not fail the whole command', async () => {
        profiles.failingUserIds.add('U1');

        await expect(useCase.execute(addEvent())).resolves.toBeUndefined();
      });
    });

    it('does not register or cancel anyone', async () => {
      await useCase.execute(addEvent());

      expect(attendance.selfCalls).toEqual([]);
      expect(attendance.proxyCalls).toEqual([]);
      expect(attendance.cancelSelfCalls).toEqual([]);
      expect(attendance.cancelProxyCalls).toEqual([]);
      expect(seasons.openCalls).toEqual([]);
    });

    it('adds the members only once when the event is redelivered', async () => {
      await useCase.execute(addEvent());
      await useCase.execute(addEvent());

      expect(seasons.addCalls).toHaveLength(1);
    });
  });

  describe('open season', () => {
    it('opens the season with the group, the start date, the count and the event time', async () => {
      await useCase.execute(text('/season 2026/12/2 12'));

      expect(seasons.openCalls).toEqual([
        {
          groupId: 'C123',
          startDate: '2026-12-02',
          count: 12,
          now: base.occurredAt,
        },
      ]);
    });

    it('replies with the first play date and the count', async () => {
      await useCase.execute(text('/season 2026/12/2 12'));

      expect(sender.replies).toEqual([
        {
          replyToken: 'RT1',
          text: '季租已開\n2026/12/02開始，共12週',
        },
      ]);
    });

    it('replies with the first play date from the outcome, not the start date', async () => {
      // 起始日不是打球日時，第一場會往後移到打球日
      seasons.outcome = {
        status: 'opened',
        firstDate: '2026-12-09',
        count: 12,
      };

      await useCase.execute(text('/season 2026/12/2 12'));

      expect(sender.replies[0]?.text).toBe('季租已開\n2026/12/09開始，共12週');
    });

    it('replies that a season already exists', async () => {
      seasons.outcome = { status: 'season-exists' };

      await useCase.execute(text('/season 2026/12/2 12'));

      expect(sender.replies).toEqual([
        { replyToken: 'RT1', text: '當前季租未結束' },
      ]);
    });

    it('still works when the sender has no userId', async () => {
      await useCase.execute(text('/season 2026/12/2 12', { userId: null }));

      expect(seasons.openCalls).toHaveLength(1);
      expect(sender.replies).toHaveLength(1);
    });

    it('does not look up the LINE profile or touch attendance', async () => {
      await useCase.execute(text('/season 2026/12/2 12'));

      expect(profiles.calls).toEqual([]);
      expect(attendance.selfCalls).toEqual([]);
      expect(attendance.proxyCalls).toEqual([]);
      expect(attendance.cancelSelfCalls).toEqual([]);
      expect(attendance.cancelProxyCalls).toEqual([]);
    });

    it('opens the season only once when the event is redelivered', async () => {
      await useCase.execute(text('/season 2026/12/2 12'));
      await useCase.execute(text('/season 2026/12/2 12'));

      expect(seasons.openCalls).toHaveLength(1);
      expect(sender.replies).toHaveLength(1);
    });
  });

  describe('register', () => {
    describe('with a name', () => {
      it('registers the guest with the group and the event time', async () => {
        await useCase.execute(text('+1 Kai'));

        expect(attendance.proxyCalls).toEqual([
          { groupId: 'C123', name: 'Kai', now: base.occurredAt },
        ]);
        expect(attendance.selfCalls).toEqual([]);
      });

      it('does not look up the LINE profile', async () => {
        await useCase.execute(text('+1 Kai'));

        expect(profiles.calls).toEqual([]);
      });

      it('still works when the sender has no userId', async () => {
        await useCase.execute(text('+1 Kai', { userId: null }));

        expect(attendance.proxyCalls).toHaveLength(1);
        expect(sender.replies[0]?.text).toContain('Kai');
      });
    });

    describe('without a name', () => {
      it('fetches the LINE display name for a first-time member', async () => {
        attendance.storedName = null;

        await useCase.execute(text('+1'));

        expect(profiles.calls).toEqual([{ groupId: 'C123', userId: 'U456' }]);
        expect(attendance.selfCalls).toEqual([
          {
            groupId: 'C123',
            lineUserId: 'U456',
            displayName: 'LINE 名字',
            now: base.occurredAt,
          },
        ]);
        expect(attendance.proxyCalls).toEqual([]);
      });

      it('reuses the stored name for an existing member without calling LINE', async () => {
        attendance.storedName = '阿凱';

        await useCase.execute(text('+1'));

        expect(profiles.calls).toEqual([]);
        expect(attendance.selfCalls[0]?.displayName).toBe('阿凱');
      });

      it('replies with the player name', async () => {
        attendance.storedName = '阿凱';

        await useCase.execute(text('+1'));

        expect(sender.replies).toHaveLength(1);
        expect(sender.replies[0]?.replyToken).toBe('RT1');
        expect(sender.replies[0]?.text).toContain('阿凱');
      });

      it('replies without registering when the sender has no userId', async () => {
        await useCase.execute(text('+1', { userId: null }));

        expect(attendance.selfCalls).toEqual([]);
        expect(profiles.calls).toEqual([]);
        expect(sender.replies).toHaveLength(1);
      });

      it('does not reply when the LINE profile lookup fails', async () => {
        profiles.fetchDisplayName = () =>
          Promise.reject(new Error('LINE profile down'));

        await expect(useCase.execute(text('+1'))).rejects.toThrow(
          'LINE profile down',
        );

        expect(attendance.selfCalls).toEqual([]);
        expect(sender.replies).toEqual([]);
      });
    });

    it('replies with the play date and the whole roster in order', async () => {
      attendance.position = 3;
      attendance.roster = ['小明', '阿華', 'Kai'];

      await useCase.execute(text('+1 Kai'));

      expect(sender.replies).toEqual([
        { replyToken: 'RT1', text: '2026/11/25\n1. 小明\n2. 阿華\n3. Kai' },
      ]);
    });

    it('marks walk-ins after their names', async () => {
      attendance.roster = ['小明', '阿華', 'Kai'];
      attendance.walkIns = ['阿華', 'Kai'];

      await useCase.execute(text('+1 Kai'));

      expect(sender.replies[0]?.text).toBe(
        '2026/11/25\n1. 小明\n2. 阿華（臨打）\n3. Kai（臨打）',
      );
    });

    it('lists absent season members after a blank line', async () => {
      attendance.roster = ['小明', 'Kai'];
      attendance.walkIns = ['Kai'];
      attendance.absentees = ['阿華', '大雄'];

      await useCase.execute(text('+1 Kai'));

      expect(sender.replies[0]?.text).toBe(
        '2026/11/25\n1. 小明\n2. Kai（臨打）\n\n請假：阿華, 大雄',
      );
    });

    it('lists absent season members even when nobody is on the roster', async () => {
      attendance.roster = [];
      attendance.absentees = ['阿華'];

      await useCase.execute(text('+1 Kai'));

      expect(sender.replies[0]?.text).toBe('2026/11/25\n\n請假：阿華');
    });

    it('keeps the play date and the whole roster when already registered', async () => {
      attendance.status = 'already-registered';
      attendance.roster = ['Kai', '阿華'];

      await useCase.execute(text('+1 Kai'));

      expect(sender.replies[0]?.text).toBe(
        'Kai 已經在名單上囉！\n2026/11/25\n1. Kai\n2. 阿華',
      );
    });

    it('replies differently when the player is already registered', async () => {
      await useCase.execute(text('+1 Kai'));

      attendance.status = 'already-registered';
      await useCase.execute(
        text('+1 Kai', { eventId: 'EVT2', replyToken: 'RT2' }),
      );

      expect(sender.replies).toHaveLength(2);
      expect(sender.replies[1]?.text).toContain('Kai');
      expect(sender.replies[1]?.text).not.toBe(sender.replies[0]?.text);
    });

    describe('on a paused week', () => {
      beforeEach(() => {
        attendance.status = 'paused';
      });

      it('replies that this week is paused', async () => {
        await useCase.execute(text('+1 Kai'));

        expect(sender.replies).toEqual([
          { replyToken: 'RT1', text: '2026/11/25 這週暫停' },
        ]);
      });

      it('replies that this week is paused for the sender', async () => {
        await useCase.execute(text('+1'));

        expect(sender.replies).toEqual([
          { replyToken: 'RT1', text: '2026/11/25 這週暫停' },
        ]);
      });
    });
  });

  describe('cancel', () => {
    describe('with a name', () => {
      it('cancels the guest with the group and the event time', async () => {
        await useCase.execute(text('-1 Kai'));

        expect(attendance.cancelProxyCalls).toEqual([
          { groupId: 'C123', name: 'Kai', now: base.occurredAt },
        ]);
        expect(attendance.cancelSelfCalls).toEqual([]);
        expect(attendance.proxyCalls).toEqual([]);
      });

      it('still works when the sender has no userId', async () => {
        await useCase.execute(text('-1 Kai', { userId: null }));

        expect(attendance.cancelProxyCalls).toHaveLength(1);
        expect(sender.replies).toHaveLength(1);
      });

      it('replies the remaining roster', async () => {
        attendance.roster = ['小明', '阿華'];

        await useCase.execute(text('-1 Kai'));

        expect(sender.replies).toEqual([
          {
            replyToken: 'RT1',
            text: '2026/11/25\n1. 小明\n2. 阿華',
          },
        ]);
      });

      it('marks walk-ins and lists absent season members', async () => {
        attendance.roster = ['小明', '阿華'];
        attendance.walkIns = ['阿華'];
        attendance.absentees = ['Kai'];

        await useCase.execute(text('-1 Kai'));

        expect(sender.replies[0]?.text).toBe(
          '2026/11/25\n1. 小明\n2. 阿華（臨打）\n\n請假：Kai',
        );
      });

      it('tells the guest is not on the roster', async () => {
        attendance.cancelStatus = 'not-registered';
        attendance.roster = ['小明'];

        await useCase.execute(text('-1 Kai'));

        expect(sender.replies[0]?.text).toBe(
          'Kai 不在名單上！\n2026/11/25\n1. 小明',
        );
      });
    });

    describe('without a name', () => {
      it('cancels the sender with the group and the event time', async () => {
        attendance.storedName = '阿凱';

        await useCase.execute(text('-1'));

        expect(attendance.cancelSelfCalls).toEqual([
          { groupId: 'C123', lineUserId: 'U456', now: base.occurredAt },
        ]);
        expect(attendance.cancelProxyCalls).toEqual([]);
      });

      it('does not look up the LINE profile', async () => {
        await useCase.execute(text('-1'));

        expect(profiles.calls).toEqual([]);
      });

      it('replies the remaining roster', async () => {
        attendance.storedName = '阿凱';
        attendance.roster = ['小明'];

        await useCase.execute(text('-1'));

        expect(sender.replies[0]?.text).toBe('2026/11/25\n1. 小明');
      });

      it('replies with the stored name when a known player is not registered', async () => {
        attendance.storedName = '阿凱';
        attendance.cancelStatus = 'not-registered';
        attendance.roster = ['小明'];

        await useCase.execute(text('-1'));

        expect(sender.replies[0]?.text).toBe(
          '阿凱 不在名單上！\n2026/11/25\n1. 小明',
        );
      });

      it('replies "你" when the sender is not a known player', async () => {
        attendance.storedName = null;
        attendance.roster = ['小明'];

        await useCase.execute(text('-1'));

        expect(sender.replies[0]?.text).toBe(
          '你不在名單上！\n2026/11/25\n1. 小明',
        );
      });

      it('replies without canceling when the sender has no userId', async () => {
        await useCase.execute(text('-1', { userId: null }));

        expect(attendance.cancelSelfCalls).toEqual([]);
        expect(sender.replies).toHaveLength(1);
      });
    });

    describe('on a paused week', () => {
      beforeEach(() => {
        attendance.cancelStatus = 'paused';
      });

      it('replies that this week is paused', async () => {
        await useCase.execute(text('-1 Kai'));

        expect(sender.replies).toEqual([
          { replyToken: 'RT1', text: '2026/11/25 這週暫停' },
        ]);
      });

      it('replies that this week is paused for the sender', async () => {
        // 不認識的人也是回暫停，不是「你不在名單上！」
        attendance.storedName = null;

        await useCase.execute(text('-1'));

        expect(sender.replies).toEqual([
          { replyToken: 'RT1', text: '2026/11/25 這週暫停' },
        ]);
      });
    });
  });
});

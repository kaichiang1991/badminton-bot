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
  type SeasonMembersAddingOutcome,
  type SeasonOpeningOutcome,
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
  constructor(private readonly commands: Record<string, LineCommand> = {}) {
    super();
  }

  interpret(text: string): LineCommand | null {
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
  readonly proxyCalls: { groupId: string; name: string; now: Date }[] = [];

  findPlayerName(): Promise<string | null> {
    return Promise.resolve(this.storedName);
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
      roster: this.roster ?? [p.displayName],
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
      roster: this.roster ?? [p.name],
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
      roster: this.roster ?? [],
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
      roster: this.roster ?? [],
    });
  }
}

class FakeMemberProfileFetcher extends MemberProfileFetcher {
  displayName = 'LINE 名字';
  readonly calls: { groupId: string; userId: string }[] = [];

  fetchDisplayName(groupId: string, userId: string): Promise<string> {
    this.calls.push({ groupId, userId });
    return Promise.resolve(this.displayName);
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

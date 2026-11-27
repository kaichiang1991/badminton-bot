import {
  HandleIncomingMessageUseCase,
  JOIN_GREETING,
} from './handle-incoming-message.use-case.js';
import type { InboundEvent, TextMessageReceived } from './inbound-event.js';
import type { LineCommand } from './line-command.js';
import {
  AttendanceRegistrar,
  type CancellationOutcome,
  type RegistrationOutcome,
} from './ports/attendance-registrar.js';
import { MemberProfileFetcher } from './ports/member-profile-fetcher.js';
import { MessageInterpreter } from './ports/message-interpreter.js';
import { MessageSender } from './ports/message-sender.js';
import { ProcessedEventStore } from './ports/processed-event-store.js';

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

/** 報名結果固定用傳入的名字、第 1 位；memberName / status 可以在測試裡改。 */
class FakeAttendanceRegistrar extends AttendanceRegistrar {
  memberName: string | null = null;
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
  readonly guestCalls: { groupId: string; guestName: string; now: Date }[] = [];

  findMemberName(): Promise<string | null> {
    return Promise.resolve(this.memberName);
  }

  registerSelf(p: {
    groupId: string;
    lineUserId: string;
    displayName: string;
    now: Date;
  }): Promise<RegistrationOutcome> {
    this.selfCalls.push(p);
    return Promise.resolve({
      status: this.status,
      playerName: p.displayName,
      position: this.position,
      playDate: '2026-11-25',
      roster: this.roster ?? [p.displayName],
    });
  }

  registerGuest(p: {
    groupId: string;
    guestName: string;
    now: Date;
  }): Promise<RegistrationOutcome> {
    this.guestCalls.push(p);
    return Promise.resolve({
      status: this.status,
      playerName: p.guestName,
      position: this.position,
      playDate: '2026-11-25',
      roster: this.roster ?? [p.guestName],
    });
  }

  /** 取消結果；本人取消時 memberName 是 null 代表找不到 Player，一律 not-registered */
  cancelStatus: CancellationOutcome['status'] = 'canceled';
  readonly cancelSelfCalls: {
    groupId: string;
    lineUserId: string;
    now: Date;
  }[] = [];
  readonly cancelGuestCalls: {
    groupId: string;
    guestName: string;
    now: Date;
  }[] = [];

  cancelSelf(p: {
    groupId: string;
    lineUserId: string;
    now: Date;
  }): Promise<CancellationOutcome> {
    this.cancelSelfCalls.push(p);
    return Promise.resolve({
      status: this.memberName === null ? 'not-registered' : this.cancelStatus,
      playerName: this.memberName,
      playDate: '2026-11-25',
      roster: this.roster ?? [],
    });
  }

  cancelGuest(p: {
    groupId: string;
    guestName: string;
    now: Date;
  }): Promise<CancellationOutcome> {
    this.cancelGuestCalls.push(p);
    return Promise.resolve({
      status: this.cancelStatus,
      playerName: p.guestName,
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
    ...overrides,
  };
}

describe('HandleIncomingMessageUseCase', () => {
  let store: FakeProcessedEventStore;
  let sender: FakeMessageSender;
  let interpreter: FakeMessageInterpreter;
  let attendance: FakeAttendanceRegistrar;
  let profiles: FakeMemberProfileFetcher;
  let useCase: HandleIncomingMessageUseCase;

  beforeEach(() => {
    attendance = new FakeAttendanceRegistrar();
    profiles = new FakeMemberProfileFetcher();
    store = new FakeProcessedEventStore();
    sender = new FakeMessageSender();
    interpreter = new FakeMessageInterpreter({
      '+1 Kai': { type: 'register', guestName: 'Kai' },
      '-1 Kai': { type: 'cancel', guestName: 'Kai' },
      '+1': { type: 'register' },
      '-1': { type: 'cancel' },
      ping: { type: 'ping' },
    });
    useCase = new HandleIncomingMessageUseCase(
      store,
      sender,
      interpreter,
      attendance,
      profiles,
    );
  });

  it('replies once with the guestName when registering', async () => {
    await useCase.execute(text('+1 Kai'));
    expect(sender.replies).toHaveLength(1);
    expect(sender.replies[0]?.text).toContain('Kai');
  });

  it('replies once with the guestName when canceling', async () => {
    await useCase.execute(text('-1 Kai'));
    expect(sender.replies).toHaveLength(1);
    expect(sender.replies[0]?.text).not.toContain('Kai');
  });

  it.each(['+1', '-1'])(
    'replies without "undefined" when %s has no guestName',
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
    );

    await expect(useCase.execute(text('ping'))).rejects.toThrow('LINE down');

    useCase = new HandleIncomingMessageUseCase(
      store,
      sender,
      interpreter,
      attendance,
      profiles,
    );
    await useCase.execute(text('ping'));
    expect(sender.replies).toEqual([]);
  });

  describe('register', () => {
    describe('with a guestName', () => {
      it('registers the guest with the group and the event time', async () => {
        await useCase.execute(text('+1 Kai'));

        expect(attendance.guestCalls).toEqual([
          { groupId: 'C123', guestName: 'Kai', now: base.occurredAt },
        ]);
        expect(attendance.selfCalls).toEqual([]);
      });

      it('does not look up the LINE profile', async () => {
        await useCase.execute(text('+1 Kai'));

        expect(profiles.calls).toEqual([]);
      });

      it('still works when the sender has no userId', async () => {
        await useCase.execute(text('+1 Kai', { userId: null }));

        expect(attendance.guestCalls).toHaveLength(1);
        expect(sender.replies[0]?.text).toContain('Kai');
      });
    });

    describe('without a guestName', () => {
      it('fetches the LINE display name for a first-time member', async () => {
        attendance.memberName = null;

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
        expect(attendance.guestCalls).toEqual([]);
      });

      it('reuses the stored name for an existing member without calling LINE', async () => {
        attendance.memberName = '阿凱';

        await useCase.execute(text('+1'));

        expect(profiles.calls).toEqual([]);
        expect(attendance.selfCalls[0]?.displayName).toBe('阿凱');
      });

      it('replies with the player name', async () => {
        attendance.memberName = '阿凱';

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
  });

  describe('cancel', () => {
    describe('with a guestName', () => {
      it('cancels the guest with the group and the event time', async () => {
        await useCase.execute(text('-1 Kai'));

        expect(attendance.cancelGuestCalls).toEqual([
          { groupId: 'C123', guestName: 'Kai', now: base.occurredAt },
        ]);
        expect(attendance.cancelSelfCalls).toEqual([]);
        expect(attendance.guestCalls).toEqual([]);
      });

      it('still works when the sender has no userId', async () => {
        await useCase.execute(text('-1 Kai', { userId: null }));

        expect(attendance.cancelGuestCalls).toHaveLength(1);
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

    describe('without a guestName', () => {
      it('cancels the sender with the group and the event time', async () => {
        attendance.memberName = '阿凱';

        await useCase.execute(text('-1'));

        expect(attendance.cancelSelfCalls).toEqual([
          { groupId: 'C123', lineUserId: 'U456', now: base.occurredAt },
        ]);
        expect(attendance.cancelGuestCalls).toEqual([]);
      });

      it('does not look up the LINE profile', async () => {
        await useCase.execute(text('-1'));

        expect(profiles.calls).toEqual([]);
      });

      it('replies the remaining roster', async () => {
        attendance.memberName = '阿凱';
        attendance.roster = ['小明'];

        await useCase.execute(text('-1'));

        expect(sender.replies[0]?.text).toBe('2026/11/25\n1. 小明');
      });

      it('replies with the stored name when a known player is not registered', async () => {
        attendance.memberName = '阿凱';
        attendance.cancelStatus = 'not-registered';
        attendance.roster = ['小明'];

        await useCase.execute(text('-1'));

        expect(sender.replies[0]?.text).toBe(
          '阿凱 不在名單上！\n2026/11/25\n1. 小明',
        );
      });

      it('replies "你" when the sender is not a known player', async () => {
        attendance.memberName = null;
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
  });
});

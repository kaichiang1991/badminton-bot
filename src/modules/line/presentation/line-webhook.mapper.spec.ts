import type {
  LineJoinEvent,
  LineLeaveEvent,
  LineMentionee,
  LineMessageEvent,
  LineWebhookEvent,
} from './line-webhook.dto.js';
import { toInboundEvents } from './line-webhook.mapper.js';

const TIMESTAMP = Date.UTC(2026, 10, 24, 12, 0, 0);

const base = {
  timestamp: TIMESTAMP,
  source: { type: 'group', groupId: 'C123', userId: 'U456' },
  mode: 'active',
  webhookEventId: 'EVT1',
  deliveryContext: { isRedelivery: false },
} as const;

function textMessage(overrides: Partial<LineMessageEvent> = {}): LineMessageEvent {
  return {
    ...base,
    type: 'message',
    replyToken: 'RT1',
    message: { type: 'text', id: 'M1', text: '+1' },
    ...overrides,
  };
}

/** `/add` 加上 mention 的文字訊息；`index` / `length` mapper 用不到，給固定值 */
function mentioning(...mentionees: LineMentionee[]): LineMessageEvent {
  return textMessage({
    message: {
      type: 'text',
      id: 'M1',
      text: '/add @someone',
      mention: { mentionees },
    },
  });
}

const user = (userId?: string, isSelf?: boolean): LineMentionee => ({
  type: 'user',
  index: 5,
  length: 8,
  ...(userId === undefined ? {} : { userId }),
  ...(isSelf === undefined ? {} : { isSelf }),
});

const all: LineMentionee = { type: 'all', index: 5, length: 4 };

function mentionedUserIds(event: LineMessageEvent) {
  const [mapped] = map(event);
  return mapped.kind === 'text-message' ? mapped.mentionedUserIds : undefined;
}

function map(...events: LineWebhookEvent[]) {
  return toInboundEvents({ destination: 'Ubot', events });
}

describe('toInboundEvents', () => {
  it('maps a group text message', () => {
    expect(map(textMessage())).toEqual([
      {
        kind: 'text-message',
        eventId: 'EVT1',
        isRedelivery: false,
        occurredAt: new Date(TIMESTAMP),
        groupId: 'C123',
        replyToken: 'RT1',
        userId: 'U456',
        text: '+1',
        mentionedUserIds: [],
      },
    ]);
  });

  describe('mentions', () => {
    it('is empty when the message has no mention', () => {
      expect(mentionedUserIds(textMessage())).toEqual([]);
    });

    it('is empty when the mentionees are empty', () => {
      expect(mentionedUserIds(mentioning())).toEqual([]);
    });

    it('maps mentioned users in order', () => {
      expect(mentionedUserIds(mentioning(user('U1'), user('U2')))).toEqual([
        'U1',
        'U2',
      ]);
    });

    it('keeps users with isSelf false', () => {
      expect(mentionedUserIds(mentioning(user('U1', false)))).toEqual(['U1']);
    });

    it('drops the bot itself', () => {
      expect(
        mentionedUserIds(mentioning(user('Ubot', true), user('U1'))),
      ).toEqual(['U1']);
    });

    it('drops @All', () => {
      expect(mentionedUserIds(mentioning(all, user('U1')))).toEqual(['U1']);
      expect(mentionedUserIds(mentioning(all))).toEqual([]);
    });

    it('drops users without a userId', () => {
      expect(mentionedUserIds(mentioning(user(), user('U1')))).toEqual(['U1']);
    });

    it('keeps a user mentioned twice', () => {
      // 去重是 conversation 的事，mapper 只轉形狀
      expect(mentionedUserIds(mentioning(user('U1'), user('U1')))).toEqual([
        'U1',
        'U1',
      ]);
    });
  });

  it('uses null when the group message has no userId', () => {
    const [event] = map(textMessage({ source: { type: 'group', groupId: 'C123' } }));
    expect(event).toMatchObject({ kind: 'text-message', userId: null });
  });

  it('keeps the redelivery flag', () => {
    const [event] = map(textMessage({ deliveryContext: { isRedelivery: true } }));
    expect(event.isRedelivery).toBe(true);
  });

  it('maps join and leave', () => {
    const join: LineJoinEvent = { ...base, type: 'join', replyToken: 'RT2' };
    const leave: LineLeaveEvent = { ...base, type: 'leave', webhookEventId: 'EVT2' };

    expect(map(join, leave)).toMatchObject([
      { kind: 'bot-joined', groupId: 'C123', replyToken: 'RT2' },
      { kind: 'bot-left', groupId: 'C123', eventId: 'EVT2' },
    ]);
  });

  it('ignores non-text messages', () => {
    expect(map(textMessage({ message: { type: 'sticker', id: 'M2' } }))).toEqual([]);
  });

  it('ignores events outside groups', () => {
    expect(map(textMessage({ source: { type: 'user', userId: 'U456' } }))).toEqual([]);
    expect(
      map(textMessage({ source: { type: 'room', roomId: 'R1', userId: 'U456' } })),
    ).toEqual([]);
  });

  it('ignores standby events', () => {
    expect(map(textMessage({ mode: 'standby' }))).toEqual([]);
  });

  it('ignores event types it does not know', () => {
    const follow = { ...base, type: 'follow', replyToken: 'RT3' };
    expect(map(follow as unknown as LineWebhookEvent)).toEqual([]);
  });

  it('returns nothing for the console verify request', () => {
    expect(map()).toEqual([]);
  });

  it('keeps order and drops only the ignored events', () => {
    const events = map(
      textMessage({ webhookEventId: 'A' }),
      textMessage({ webhookEventId: 'B', message: { type: 'image', id: 'M3' } }),
      textMessage({ webhookEventId: 'C' }),
    );
    expect(events.map((e) => e.eventId)).toEqual(['A', 'C']);
  });
});

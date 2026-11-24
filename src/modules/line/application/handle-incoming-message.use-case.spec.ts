import {
  HandleIncomingMessageUseCase,
  JOIN_GREETING,
} from './handle-incoming-message.use-case.js';
import type { InboundEvent, TextMessageReceived } from './inbound-event.js';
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

const base = {
  eventId: 'EVT1',
  isRedelivery: false,
  occurredAt: new Date('2026-11-24T12:00:00Z'),
  groupId: 'C123',
};

function text(value: string, overrides: Partial<TextMessageReceived> = {}): InboundEvent {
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
  let useCase: HandleIncomingMessageUseCase;

  beforeEach(() => {
    store = new FakeProcessedEventStore();
    sender = new FakeMessageSender();
    useCase = new HandleIncomingMessageUseCase(store, sender);
  });

  it('replies pong to ping', async () => {
    await useCase.execute(text('ping'));
    expect(sender.replies).toEqual([{ replyToken: 'RT1', text: 'pong' }]);
  });

  it('accepts ping with surrounding spaces and any case', async () => {
    await useCase.execute(text('  PING '));
    expect(sender.replies).toHaveLength(1);
  });

  it('ignores ordinary chat', async () => {
    await useCase.execute(text('明天天氣如何'));
    expect(sender.replies).toEqual([]);
  });

  it('greets the group when the bot joins', async () => {
    await useCase.execute({ ...base, kind: 'bot-joined', replyToken: 'RT2' });
    expect(sender.replies).toEqual([{ replyToken: 'RT2', text: JOIN_GREETING }]);
  });

  it('does not reply when the bot leaves', async () => {
    await useCase.execute({ ...base, kind: 'bot-left' });
    expect(sender.replies).toEqual([]);
  });

  it('handles the same eventId only once', async () => {
    await useCase.execute(text('ping'));
    await useCase.execute(text('ping', { isRedelivery: true, replyToken: 'RT9' }));
    expect(sender.replies).toEqual([{ replyToken: 'RT1', text: 'pong' }]);
  });

  it('marks ignored events as processed too', async () => {
    await useCase.execute(text('hello'));
    expect(store.seen.has('EVT1')).toBe(true);
  });

  it('does not retry an event whose reply failed', async () => {
    const failing = new FakeMessageSender();
    failing.reply = () => Promise.reject(new Error('LINE down'));
    useCase = new HandleIncomingMessageUseCase(store, failing);

    await expect(useCase.execute(text('ping'))).rejects.toThrow('LINE down');

    useCase = new HandleIncomingMessageUseCase(store, sender);
    await useCase.execute(text('ping'));
    expect(sender.replies).toEqual([]);
  });
});

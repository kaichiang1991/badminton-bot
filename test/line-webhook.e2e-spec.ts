import { createHmac } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { LINE_REPLY_URL } from './../src/modules/line/infrastructure/line-messaging.client.js';

const SECRET = process.env.LINE_CHANNEL_SECRET!;

function sign(body: string): string {
  return createHmac('sha256', SECRET).update(body).digest('base64');
}

function groupText(text: string, webhookEventId = 'EVT1') {
  return {
    type: 'message',
    timestamp: Date.now(),
    source: { type: 'group', groupId: 'C123', userId: 'U456' },
    mode: 'active',
    webhookEventId,
    deliveryContext: { isRedelivery: false },
    replyToken: `RT-${webhookEventId}`,
    message: { type: 'text', id: 'M1', text },
  };
}

function webhookBody(...events: unknown[]): string {
  return JSON.stringify({ destination: 'Ubot', events });
}

describe('POST /webhook (e2e)', () => {
  let app: INestApplication<App>;
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(async () => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    // 和 main.ts 一樣開 rawBody，驗簽才拿得到原始 body
    app = moduleRef.createNestApplication({ rawBody: true, logger: false });
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    vi.unstubAllGlobals();
  });

  function post(body: string, signature = sign(body)) {
    return request(app.getHttpServer())
      .post('/webhook')
      .set('Content-Type', 'application/json')
      .set('x-line-signature', signature)
      .send(body);
  }

  it('replies pong to ping in a group', async () => {
    await post(webhookBody(groupText('ping'))).expect(200);

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(LINE_REPLY_URL);
    expect(JSON.parse(init?.body as string)).toEqual({
      replyToken: 'RT-EVT1',
      messages: [{ type: 'text', text: 'pong' }],
    });
  });

  it('rejects a wrong signature with 401 and does nothing', async () => {
    await post(webhookBody(groupText('ping')), sign('something else')).expect(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects a missing signature with 401', async () => {
    await request(app.getHttpServer())
      .post('/webhook')
      .set('Content-Type', 'application/json')
      .send(webhookBody(groupText('ping')))
      .expect(401);
  });

  it('answers the console verify request (no events) with 200', async () => {
    await post(webhookBody()).expect(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('handles a redelivered event only once', async () => {
    const body = webhookBody(groupText('ping', 'EVT-DUP'));
    await post(body).expect(200);
    await post(body).expect(200);

    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('still returns 200 and handles later events when one reply fails', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response('bad token', { status: 400 }))
      .mockResolvedValueOnce(new Response('{}', { status: 200 }));

    await post(webhookBody(groupText('ping', 'A'), groupText('ping', 'B'))).expect(200);

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

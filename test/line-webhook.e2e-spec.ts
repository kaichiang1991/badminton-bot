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

function groupText(text: string, webhookEventId = 'EVT1', groupId = 'C123') {
  return {
    type: 'message',
    timestamp: Date.now(),
    source: { type: 'group', groupId, userId: 'U456' },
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

  /**
   * 走真的 conversation + attendance（in-memory），確認 LineModule 的綁定接得起來。
   * 只用代報：本人 +1 會打 LINE profile API，fetch mock 回的 {} 沒有 displayName。
   * attendance 的 in-memory repository 是 useValue，同一個 process 內跨 app 實例共用，
   * 所以用獨立的 groupId 避免被其他測試的資料影響。打球日依執行當天而定，只比對名單。
   */
  it('registers and cancels a guest through +1 / -1', async () => {
    const groupId = 'C-E2E-CANCEL';
    const replyText = (call: number) =>
      (JSON.parse(fetchMock.mock.calls[call][1]?.body as string) as {
        messages: { text: string }[];
      }).messages[0].text;

    await post(
      webhookBody(
        groupText('+1 小明', 'R1', groupId),
        groupText('+1 阿華', 'R2', groupId),
        groupText('-1 小明', 'R3', groupId),
        groupText('-1 小明', 'R4', groupId),
      ),
    ).expect(200);

    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(replyText(1)).toMatch(/\n1\. 小明\n2\. 阿華$/);
    expect(replyText(2)).toMatch(/^\d{4}\/\d{2}\/\d{2}\n1\. 阿華$/);
    expect(replyText(3)).toMatch(/^小明 不在名單上！\n\d{4}\/\d{2}\/\d{2}\n1\. 阿華$/);
  });

  /**
   * 走真的 conversation + attendance（in-memory）：/season 從解析、開季到回覆。
   * 起始日用固定的未來日期（2030/1/2 是週三），結果不受執行當天影響；
   * season repository 也是跨 app 實例共用，所以用獨立的 groupId。
   */
  it('opens a season through /season and rejects a second one', async () => {
    const groupId = 'C-E2E-SEASON';
    const replyText = (call: number) =>
      (JSON.parse(fetchMock.mock.calls[call][1]?.body as string) as {
        messages: { text: string }[];
      }).messages[0].text;

    await post(
      webhookBody(
        groupText('/season 2030/1/2 12', 'S1', groupId),
        groupText('/season 2030/1/9 8', 'S2', groupId),
      ),
    ).expect(200);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(replyText(0)).toBe('季租已開\n2030/01/02開始，共12週');
    expect(replyText(1)).toBe('當前季租未結束');
  });

  it('replies with the usage when the /season arguments are wrong', async () => {
    await post(webhookBody(groupText('/season 2030/1/2 31', 'S3'))).expect(200);

    expect(fetchMock).toHaveBeenCalledOnce();
    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(init?.body as string)).toEqual({
      replyToken: 'RT-S3',
      messages: [
        {
          type: 'text',
          text: '用法：/season 起始日 次數（1～30）\n例如：/season 2026/12/2 12',
        },
      ],
    });
  });
});

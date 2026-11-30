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

/** LINE webhook 裡 mention 的對象；`index` / `length` 程式用不到，給固定值 */
type Mentionee =
  { type: 'user'; userId?: string; isSelf?: boolean } | { type: 'all' };

/** 帶 mention 的群組文字訊息（`/add @Kai`） */
function groupTextMentioning(
  text: string,
  mentionees: Mentionee[],
  webhookEventId: string,
  groupId: string,
) {
  const event = groupText(text, webhookEventId, groupId);
  return {
    ...event,
    message: {
      ...event.message,
      mention: {
        mentionees: mentionees.map((mentionee) => ({
          index: 5,
          length: 4,
          ...mentionee,
        })),
      },
    },
  };
}

const LINE_PROFILE_URL = (groupId: string, userId: string) =>
  `https://api.line.me/v2/bot/group/${groupId}/member/${userId}`;

/** fetch 的第一個參數可能是字串、URL 或 Request，統一取出網址 */
function urlOf(input: Parameters<typeof fetch>[0]): string {
  if (typeof input === 'string') return input;
  return input instanceof URL ? input.href : input.url;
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
    await post(webhookBody(groupText('ping')), sign('something else')).expect(
      401,
    );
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

    await post(
      webhookBody(groupText('ping', 'A'), groupText('ping', 'B')),
    ).expect(200);

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  /**
   * 走真的 conversation + attendance（Postgres 的測試資料庫），確認 LineModule 的綁定接得起來。
   * 只用代報：本人 +1 會打 LINE profile API，fetch mock 回的 {} 沒有 displayName。
   * 測試資料庫只在整輪 e2e 開始前清一次，資料跨測試、跨 app 實例都還在，
   * 所以用獨立的 groupId 避免被其他測試的資料影響。打球日依執行當天而定，只比對名單。
   */
  it('registers and cancels a guest through +1 / -1', async () => {
    const groupId = 'C-E2E-CANCEL';
    const replyText = (call: number) =>
      (
        JSON.parse(fetchMock.mock.calls[call][1]?.body as string) as {
          messages: { text: string }[];
        }
      ).messages[0].text;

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
    expect(replyText(3)).toMatch(
      /^小明 不在名單上！\n\d{4}\/\d{2}\/\d{2}\n1\. 阿華$/,
    );
  });

  /**
   * 走真的 conversation + attendance（Postgres 的測試資料庫）：/season 從解析、開季到回覆。
   * 起始日用固定的未來日期（2030/1/2 是週三），結果不受執行當天影響；
   * 季的資料同樣跨測試留在資料庫，所以用獨立的 groupId。
   */
  it('opens a season through /season and rejects a second one', async () => {
    const groupId = 'C-E2E-SEASON';
    const replyText = (call: number) =>
      (
        JSON.parse(fetchMock.mock.calls[call][1]?.body as string) as {
          messages: { text: string }[];
        }
      ).messages[0].text;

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

  /**
   * 走真的 conversation + attendance（Postgres 的測試資料庫）：/add 從 webhook 的 mention、查 LINE profile、
   * 加入季租到回覆。fetch 依網址分開回應：profile API 回 displayName（U-GONE 回 404），其餘是 reply。
   * 季用固定的未來日期：還沒開始的季也算「目前這一季」，結果不受執行當天影響；
   * 這週的場次沒有開，所以 /add 不會動到名單。資料跨測試留在資料庫，用獨立的 groupId。
   */
  describe('/add', () => {
    const groupId = 'C-E2E-ADD';
    const PROFILES: Record<string, string> = { 'U-KAI': 'Kai', 'U-AMY': 'Amy' };

    const KAI: Mentionee = { type: 'user', userId: 'U-KAI' };
    const AMY: Mentionee = { type: 'user', userId: 'U-AMY' };
    const GONE: Mentionee = { type: 'user', userId: 'U-GONE' };
    const BOT: Mentionee = { type: 'user', userId: 'Ubot', isSelf: true };
    const ALL: Mentionee = { type: 'all' };

    const urlsOf = () => fetchMock.mock.calls.map(([url]) => urlOf(url));

    /** 只看 reply API 的呼叫（profile API 的呼叫不算），依序的回覆文字 */
    const replyTexts = () =>
      fetchMock.mock.calls
        .filter(([url]) => url === LINE_REPLY_URL)
        .map(
          ([, init]) =>
            (
              JSON.parse(init?.body as string) as {
                messages: { text: string }[];
              }
            ).messages[0].text,
        );

    beforeEach(() => {
      fetchMock.mockImplementation((input) => {
        const url = urlOf(input);
        const userId = url.startsWith(LINE_PROFILE_URL(groupId, ''))
          ? url.slice(LINE_PROFILE_URL(groupId, '').length)
          : null;

        if (userId === null) {
          return Promise.resolve(new Response('{}', { status: 200 }));
        }
        const displayName = PROFILES[userId];
        return Promise.resolve(
          displayName === undefined
            ? new Response('{"message":"Not found"}', { status: 404 })
            : new Response(JSON.stringify({ displayName }), { status: 200 }),
        );
      });
    });

    it('adds the mentioned users to the season', async () => {
      await post(
        webhookBody(
          // 還沒開季
          groupTextMentioning('/add @Kai', [KAI], 'A1', groupId),
          groupText('/season 2030/1/2 12', 'A2', groupId),
          // bot 自己、@All 被濾掉；U-GONE 查不到 profile，只略過他
          groupTextMentioning(
            '/add @Kai @Amy @Gone @bot @All',
            [KAI, AMY, GONE, BOT, ALL],
            'A3',
            groupId,
          ),
          // Kai 已經是成員，也已經有 Player（不再查 profile）
          groupTextMentioning('/add @Kai', [KAI], 'A4', groupId),
        ),
      ).expect(200);

      const replies = replyTexts();
      expect(replies).toHaveLength(4);
      expect(replies[0]).toBe('目前沒有季租，請先用 /season 開季');
      expect(replies[1]).toBe('季租已開\n2030/01/02開始，共12週');
      // 同一次 /add 的人彼此不保證順序
      expect(replies[2]).toMatch(
        /^已加入季租：(Kai、Amy|Amy、Kai)\n查不到資料：1 人$/,
      );
      expect(replies[3]).toBe('已經是成員：Kai');

      const urls = urlsOf();
      // A1、A3 各查一次；A4 時 Kai 已有 Player，不打 profile API
      expect(
        urls.filter((url) => url === LINE_PROFILE_URL(groupId, 'U-KAI')),
      ).toHaveLength(2);
      // bot 自己不會被拿去查 profile
      expect(urls).not.toContain(LINE_PROFILE_URL(groupId, 'Ubot'));
    });

    it('replies with the usage when nobody is mentioned', async () => {
      await post(webhookBody(groupText('/add 小明', 'A5', groupId))).expect(
        200,
      );

      expect(replyTexts()).toEqual([
        '用法：/add @成員（可以一次多人）\n例如：/add @小明 @小華',
      ]);
      expect(fetchMock).toHaveBeenCalledOnce();
    });

    it('replies with the usage when only the bot and @All are mentioned', async () => {
      await post(
        webhookBody(
          groupTextMentioning('/add @bot @All', [BOT, ALL], 'A6', groupId),
        ),
      ).expect(200);

      expect(replyTexts()).toEqual([
        '用法：/add @成員（可以一次多人）\n例如：/add @小明 @小華',
      ]);
    });
  });

  /**
   * 走真的 conversation + attendance（Postgres 的測試資料庫）：/pause 從解析、暫停到回覆。
   * 資料跨測試留在資料庫，每個情境用獨立的 groupId。
   */
  describe('/pause', () => {
    const replyTexts = () =>
      fetchMock.mock.calls.map(
        ([, init]) =>
          (
            JSON.parse(init?.body as string) as {
              messages: { text: string }[];
            }
          ).messages[0].text,
      );

    // 每次 fetch 給新的 Response（同一個 Response 的 body 只能讀一次）
    beforeEach(() => {
      fetchMock.mockImplementation(() =>
        Promise.resolve(new Response('{}', { status: 200 })),
      );
    });

    /** 季用固定的未來日期（2030/1/2 是週三，12 週到 2030/3/20），結果不受執行當天影響 */
    it('pauses a play day of the season by its date', async () => {
      const groupId = 'C-E2E-PAUSE';

      await post(
        webhookBody(
          groupText('/pause 2030/1/9', 'P1', groupId),
          groupText('/season 2030/1/2 12', 'P2', groupId),
          groupText('/pause 2030/1/9', 'P3', groupId),
          groupText('/pause 2030/1/9', 'P4', groupId),
          // 週四
          groupText('/pause 2030/1/10', 'P5', groupId),
          // 最後一場之後的週三
          groupText('/pause 2031/1/1', 'P6', groupId),
          // 沒給日期 = 目前場次那週，季還沒開始
          groupText('/pause', 'P7', groupId),
          groupText('/pause abc', 'P8', groupId),
        ),
      ).expect(200);

      const replies = replyTexts();
      expect(replies).toHaveLength(8);
      expect(replies[0]).toBe('目前沒有季租，請先用 /season 開季');
      expect(replies[1]).toBe('季租已開\n2030/01/02開始，共12週');
      expect(replies[2]).toBe('已暫停 2030/01/09\n最後一場順延到 2030/03/27');
      expect(replies[3]).toBe('2030/01/09 已經暫停了');
      expect(replies[4]).toBe('2030/01/10 不是打球日');
      expect(replies[5]).toBe('2031/01/01 不在這一季的期間內');
      expect(replies[6]).toMatch(/^\d{4}\/\d{2}\/\d{2} 不在這一季的期間內$/);
      expect(replies[7]).toBe(
        '用法：/pause 或 /pause 日期\n例如：/pause 2026/12/30',
      );
    });

    /**
     * 季從今天（台北日期）開始，目前場次那週就在季裡：/pause 之後同一週的 +1 回「這週暫停」。
     * 打球日依執行當天而定，只比對格式，並確認兩則回覆是同一天。
     */
    it('makes +1 reply that the week is paused after /pause', async () => {
      const groupId = 'C-E2E-PAUSE-NOW';
      const today = new Date(Date.now() + 8 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10)
        .replaceAll('-', '/');

      await post(
        webhookBody(
          groupText(`/season ${today} 5`, 'P10', groupId),
          groupText('+1 小明', 'P11', groupId),
          groupText('/pause', 'P12', groupId),
          groupText('+1 阿華', 'P13', groupId),
          groupText('-1 小明', 'P14', groupId),
        ),
      ).expect(200);

      const replies = replyTexts();
      expect(replies).toHaveLength(5);
      // 季開了但沒有季租成員，報名的人都是臨打
      expect(replies[1]).toMatch(/\n1\. 小明（臨打）$/);

      const paused = /^已暫停 (\d{4}\/\d{2}\/\d{2})\n最後一場順延到 /.exec(
        replies[2],
      );
      expect(paused).not.toBeNull();
      expect(replies[3]).toBe(`${paused?.[1]} 這週暫停`);
      expect(replies[4]).toBe(`${paused?.[1]} 這週暫停`);
    });
  });

  /**
   * 走真的 conversation + attendance（Postgres 的測試資料庫）：/resume 從解析、取消暫停到回覆。
   * 資料跨測試留在資料庫，每個情境用獨立的 groupId。
   */
  describe('/resume', () => {
    const replyTexts = () =>
      fetchMock.mock.calls.map(
        ([, init]) =>
          (
            JSON.parse(init?.body as string) as {
              messages: { text: string }[];
            }
          ).messages[0].text,
      );

    // 每次 fetch 給新的 Response（同一個 Response 的 body 只能讀一次）
    beforeEach(() => {
      fetchMock.mockImplementation(() =>
        Promise.resolve(new Response('{}', { status: 200 })),
      );
    });

    /** 季用固定的未來日期（2030/1/2 是週三，12 週到 2030/3/20），結果不受執行當天影響 */
    it('resumes a paused play day of the season by its date', async () => {
      const groupId = 'C-E2E-RESUME';

      await post(
        webhookBody(
          groupText('/resume 2030/1/9', 'U1', groupId),
          groupText('/season 2030/1/2 12', 'U2', groupId),
          groupText('/resume 2030/1/9', 'U3', groupId),
          groupText('/pause 2030/1/9', 'U4', groupId),
          groupText('/resume 2030/1/9', 'U5', groupId),
          groupText('/resume 2030/1/9', 'U6', groupId),
          // 週四
          groupText('/resume 2030/1/10', 'U7', groupId),
          groupText('/resume abc', 'U8', groupId),
        ),
      ).expect(200);

      const replies = replyTexts();
      expect(replies).toHaveLength(8);
      expect(replies[0]).toBe('目前沒有季租，請先用 /season 開季');
      expect(replies[2]).toBe('2030/01/09 沒有暫停');
      expect(replies[3]).toBe('已暫停 2030/01/09\n最後一場順延到 2030/03/27');
      expect(replies[4]).toBe('已恢復 2030/01/09\n最後一場提前到 2030/03/20');
      expect(replies[5]).toBe('2030/01/09 沒有暫停');
      expect(replies[6]).toBe('2030/01/10 不是打球日');
      expect(replies[7]).toBe(
        '用法：/resume 或 /resume 日期\n例如：/resume 2026/12/30',
      );
    });

    /**
     * 季從今天（台北日期）開始：/pause 之後 +1 回「這週暫停」，/resume 之後 +1 照常報名，
     * 而且暫停前已報名的人還在名單上。打球日依執行當天而定，只比對名單。
     */
    it('lets +1 register again after /resume and keeps the earlier roster', async () => {
      const groupId = 'C-E2E-RESUME-NOW';
      const today = new Date(Date.now() + 8 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10)
        .replaceAll('-', '/');

      await post(
        webhookBody(
          groupText(`/season ${today} 5`, 'U10', groupId),
          groupText('+1 小明', 'U11', groupId),
          groupText('/pause', 'U12', groupId),
          groupText('+1 阿華', 'U13', groupId),
          groupText('/resume', 'U14', groupId),
          groupText('+1 阿華', 'U15', groupId),
        ),
      ).expect(200);

      const replies = replyTexts();
      expect(replies).toHaveLength(6);
      expect(replies[3]).toMatch(/^\d{4}\/\d{2}\/\d{2} 這週暫停$/);
      expect(replies[4]).toMatch(
        /^已恢復 \d{4}\/\d{2}\/\d{2}\n最後一場提前到 /,
      );
      expect(replies[5]).toMatch(
        /^\d{4}\/\d{2}\/\d{2}\n1\. 小明（臨打）\n2\. 阿華（臨打）$/,
      );
    });
  });

  /**
   * 走真的 conversation + attendance（Postgres 的測試資料庫）：/detail 從解析、查季到回覆。
   * 成員名字的查法由 attendance 的整合測試驗，這裡不加成員，省掉 profile API 的 mock。
   */
  describe('/detail', () => {
    const replyTexts = () =>
      fetchMock.mock.calls.map(
        ([, init]) =>
          (
            JSON.parse(init?.body as string) as {
              messages: { text: string }[];
            }
          ).messages[0].text,
      );

    // 每次 fetch 給新的 Response（同一個 Response 的 body 只能讀一次）
    beforeEach(() => {
      fetchMock.mockImplementation(() =>
        Promise.resolve(new Response('{}', { status: 200 })),
      );
    });

    /** 季用固定的未來日期（2030/1/2 是週三，12 週到 2030/3/20），還沒開始所以剩 12 次 */
    it('replies with the detail of the season', async () => {
      const groupId = 'C-E2E-DETAIL';

      await post(
        webhookBody(
          groupText('/detail', 'D1', groupId),
          groupText('/season 2030/1/2 12', 'D2', groupId),
          groupText('/detail', 'D3', groupId),
          groupText('/pause 2030/1/9', 'D4', groupId),
          groupText('/detail', 'D5', groupId),
          groupText('/detail abc', 'D6', groupId),
        ),
      ).expect(200);

      const replies = replyTexts();
      expect(replies).toHaveLength(6);
      expect(replies[0]).toBe('目前沒有季租，請先用 /season 開季');
      expect(replies[2]).toBe(
        '本季：2030/01/02 ～ 2030/03/20' +
          '\n剩 12 次' +
          '\n成員：尚無，用 /add 加入',
      );
      expect(replies[4]).toBe(
        '本季：2030/01/02 ～ 2030/03/27' +
          '\n剩 12 次' +
          '\n暫停：2030/01/09' +
          '\n成員：尚無，用 /add 加入',
      );
      expect(replies[5]).toBe('用法：/detail');
    });
  });
});

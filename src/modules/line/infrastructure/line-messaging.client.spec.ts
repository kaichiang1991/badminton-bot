import {
  LINE_REPLY_URL,
  LineApiError,
  LineMessagingClient,
} from './line-messaging.client.js';

const TOKEN = 'test-access-token';

describe('LineMessagingClient', () => {
  const fetchMock = vi.fn<typeof fetch>();
  const client = new LineMessagingClient({
    channelSecret: 'unused',
    channelAccessToken: TOKEN,
  });

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts a text reply with the bearer token', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 200 }));

    await client.reply('RT1', 'pong');

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(LINE_REPLY_URL);
    expect(init?.method).toBe('POST');
    expect(init?.headers).toMatchObject({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${TOKEN}`,
    });
    expect(JSON.parse(init?.body as string)).toEqual({
      replyToken: 'RT1',
      messages: [{ type: 'text', text: 'pong' }],
    });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('throws LineApiError with status and LINE detail on failure', async () => {
    fetchMock.mockResolvedValue(
      new Response('{"message":"Invalid reply token"}', { status: 400 }),
    );

    const error = await client.reply('RT1', 'pong').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(LineApiError);
    expect(error).toMatchObject({
      status: 400,
      detail: '{"message":"Invalid reply token"}',
    });
  });

  it('does not put the access token in the error', async () => {
    fetchMock.mockResolvedValue(new Response('unauthorized', { status: 401 }));

    const error = (await client.reply('RT1', 'pong').catch((e: unknown) => e)) as Error;

    expect(error.message).not.toContain(TOKEN);
  });

  it('lets network errors propagate', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));

    await expect(client.reply('RT1', 'pong')).rejects.toThrow('fetch failed');
  });
});

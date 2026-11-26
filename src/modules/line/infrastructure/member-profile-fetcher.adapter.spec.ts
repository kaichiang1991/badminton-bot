import { LineApiError } from './line-messaging.client.js';
import { MemberProfileFetcherAdapter } from './member-profile-fetcher.adapter.js';

const TOKEN = 'test-access-token';

describe('MemberProfileFetcherAdapter', () => {
  const fetchMock = vi.fn<typeof fetch>();
  const adapter = new MemberProfileFetcherAdapter({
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

  const ok = (body: unknown) =>
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify(body), { status: 200 }),
    );

  it('gets the group member profile with the bearer token', async () => {
    ok({ userId: 'U456', displayName: '小明', pictureUrl: 'https://x' });

    await adapter.fetchDisplayName('C123', 'U456');

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.line.me/v2/bot/group/C123/member/U456');
    expect(init?.method ?? 'GET').toBe('GET');
    expect(init?.headers).toMatchObject({ Authorization: `Bearer ${TOKEN}` });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('returns the displayName', async () => {
    ok({ userId: 'U456', displayName: '小明' });

    await expect(adapter.fetchDisplayName('C123', 'U456')).resolves.toBe(
      '小明',
    );
  });

  it('throws when the response has no displayName', async () => {
    ok({ userId: 'U456' });

    await expect(adapter.fetchDisplayName('C123', 'U456')).rejects.toThrow();
  });

  it('throws LineApiError with status and LINE detail on failure', async () => {
    fetchMock.mockResolvedValue(
      new Response('{"message":"Not found"}', { status: 404 }),
    );

    const error = await adapter
      .fetchDisplayName('C123', 'U456')
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(LineApiError);
    expect(error).toMatchObject({
      status: 404,
      detail: '{"message":"Not found"}',
    });
  });

  it('does not put the access token in the error', async () => {
    fetchMock.mockResolvedValue(new Response('unauthorized', { status: 401 }));

    const error = (await adapter
      .fetchDisplayName('C123', 'U456')
      .catch((e: unknown) => e)) as Error;

    expect(error.message).not.toContain(TOKEN);
  });

  it('lets network errors propagate', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));

    await expect(adapter.fetchDisplayName('C123', 'U456')).rejects.toThrow(
      'fetch failed',
    );
  });
});

import { loadLineConfig } from './line.config.js';

describe('loadLineConfig', () => {
  it('reads secret and access token from env', () => {
    const config = loadLineConfig({
      LINE_CHANNEL_SECRET: 'secret',
      LINE_CHANNEL_ACCESS_TOKEN: 'token',
    });

    expect(config).toEqual({
      channelSecret: 'secret',
      channelAccessToken: 'token',
    });
  });

  it('throws listing every missing variable', () => {
    expect(() => loadLineConfig({})).toThrow(
      'Missing required env: LINE_CHANNEL_SECRET, LINE_CHANNEL_ACCESS_TOKEN',
    );
  });

  it('treats empty strings as missing', () => {
    expect(() =>
      loadLineConfig({ LINE_CHANNEL_SECRET: '', LINE_CHANNEL_ACCESS_TOKEN: 'token' }),
    ).toThrow('Missing required env: LINE_CHANNEL_SECRET');
  });

  it('does not leak values in the error message', () => {
    expect(() => loadLineConfig({ LINE_CHANNEL_SECRET: 'super-secret' })).toThrow(
      /^((?!super-secret).)*$/,
    );
  });
});

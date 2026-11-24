import { createHmac } from 'node:crypto';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { LineSignatureGuard, verifySignature } from './line-signature.guard.js';

const SECRET = 'test-secret';
const BODY = Buffer.from('{"destination":"U123","events":[]}');

function sign(body: Buffer, secret = SECRET): string {
  return createHmac('sha256', secret).update(body).digest('base64');
}

function contextFor(req: {
  headers: Record<string, string | string[] | undefined>;
  rawBody?: Buffer;
}): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

describe('verifySignature', () => {
  it('accepts a correct signature', () => {
    expect(verifySignature(SECRET, BODY, sign(BODY))).toBe(true);
  });

  it('rejects a signature made with another secret', () => {
    expect(verifySignature(SECRET, BODY, sign(BODY, 'other'))).toBe(false);
  });

  it('rejects when the body was tampered with', () => {
    const tampered = Buffer.from(BODY.toString().replace('U123', 'U124'));
    expect(verifySignature(SECRET, tampered, sign(BODY))).toBe(false);
  });

  it('returns false instead of throwing on a signature of different length', () => {
    expect(verifySignature(SECRET, BODY, 'short')).toBe(false);
    expect(verifySignature(SECRET, BODY, '')).toBe(false);
  });
});

describe('LineSignatureGuard', () => {
  const guard = new LineSignatureGuard({
    channelSecret: SECRET,
    channelAccessToken: 'unused',
  });

  it('lets a correctly signed request through', () => {
    const ctx = contextFor({
      headers: { 'x-line-signature': sign(BODY) },
      rawBody: BODY,
    });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('throws 401 on a wrong signature', () => {
    const ctx = contextFor({
      headers: { 'x-line-signature': sign(BODY, 'other') },
      rawBody: BODY,
    });
    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
  });

  it('throws 401 when the header is missing', () => {
    const ctx = contextFor({ headers: {}, rawBody: BODY });
    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
  });

  it('throws 401 when the header is repeated', () => {
    const ctx = contextFor({
      headers: { 'x-line-signature': [sign(BODY), sign(BODY)] },
      rawBody: BODY,
    });
    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
  });

  it('throws 401 when rawBody is missing', () => {
    const ctx = contextFor({ headers: { 'x-line-signature': sign(BODY) } });
    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
  });
});

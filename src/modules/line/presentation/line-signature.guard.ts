import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
  type RawBodyRequest,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import type { Request } from 'express';
import { lineConfig } from '../line.config.js';

export const LINE_SIGNATURE_HEADER = 'x-line-signature';

/**
 * LINE 簽章 = Base64(HMAC-SHA256(channel secret, 原始 body))。
 * 用 bytes 比對、constant-time，避免 timing attack。
 */
export function verifySignature(
  secret: string,
  rawBody: Buffer,
  signature: string,
): boolean {
  const expected = createHmac('sha256', secret).update(rawBody).digest();
  const actual = Buffer.from(signature, 'base64');
  // timingSafeEqual 長度不同會 throw，先擋掉
  if (actual.length !== expected.length) {
    return false;
  }
  return timingSafeEqual(actual, expected);
}

@Injectable()
export class LineSignatureGuard implements CanActivate {
  constructor(
    @Inject(lineConfig.KEY)
    private readonly config: ConfigType<typeof lineConfig>,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<RawBodyRequest<Request>>();
    const signature = req.headers[LINE_SIGNATURE_HEADER];

    if (
      typeof signature !== 'string' ||
      !req.rawBody ||
      !verifySignature(this.config.channelSecret, req.rawBody, signature)
    ) {
      throw new UnauthorizedException('Invalid LINE signature');
    }
    return true;
  }
}

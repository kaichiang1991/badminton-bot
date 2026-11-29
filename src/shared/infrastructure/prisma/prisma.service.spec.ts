import { ConfigService } from '@nestjs/config';
import { PrismaService } from './prisma.service.js';

const DATABASE_URL =
  'postgresql://badminton:badminton@localhost:5432/badminton_bot';

describe('PrismaService', () => {
  it('should not connect to the database on construction', () => {
    // port 1 沒有東西在聽：如果建構時就連線，這裡會丟錯
    const config = new ConfigService({
      DATABASE_URL: 'postgresql://user:pass@127.0.0.1:1/db',
    });

    expect(() => new PrismaService(config)).not.toThrow();
  });

  it('should throw when DATABASE_URL is missing', () => {
    const config = new ConfigService({});

    expect(() => new PrismaService(config)).toThrow(/DATABASE_URL/);
  });

  it('should disconnect when the module is destroyed', async () => {
    const service = new PrismaService(new ConfigService({ DATABASE_URL }));
    const disconnect = vi.spyOn(service, '$disconnect').mockResolvedValue();

    await service.onModuleDestroy();

    expect(disconnect).toHaveBeenCalledOnce();
  });
});

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service.js';
import { Attendance } from '../domain/attendance.js';
import { PlayerId } from '../domain/player-id.js';
import { SessionRepository } from '../domain/ports/session.repository.js';
import { SessionId } from '../domain/session-id.js';
import { Session } from '../domain/session.js';

/**
 * SessionRepository 的 Postgres 實作。
 *
 * Session 聚合跨兩張表：`sessions`（場次本身）和 `attendances`（名單）。
 * 聚合是一致性邊界，所以讀要一次讀齊、寫要在同一個 transaction 裡寫完。
 */
@Injectable()
export class PrismaSessionRepository extends SessionRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findById(id: SessionId): Promise<Session | null> {
    const row = await this.prisma.session.findUnique({
      where: { groupId_week: keyOf(id) },
      include: {
        // 和 Session.roster 同樣的順序：先依報名時間，同時間依放入順序
        attendances: {
          orderBy: [{ registeredAt: 'asc' }, { position: 'asc' }],
        },
      },
    });
    if (!row) return null;

    return Session.restore({
      id,
      attendances: row.attendances.map((attendance) =>
        Attendance.of(
          PlayerId.of(attendance.playerId),
          attendance.registeredAt,
        ),
      ),
    });
  }

  async save(session: Session): Promise<void> {
    const key = keyOf(session.id);
    // roster 已經排好序（同時間維持放入順序），陣列位置就是 position
    const attendances = session.roster.map((attendance, position) => ({
      ...key,
      playerId: attendance.id.value,
      registeredAt: attendance.registeredAt,
      position,
    }));

    // 整份名單換掉：刪掉這一場原本的報名，再照聚合現在的樣子寫回去。
    // 不比對差異（誰新增、誰取消），一場頂多幾十人，整批重寫最簡單也不會漏。
    // 三個動作包在同一個 transaction：中途失敗就全部不算，不會留下只刪沒寫的名單。
    await this.prisma.$transaction([
      this.prisma.session.upsert({
        where: { groupId_week: key },
        create: key,
        update: {},
      }),
      this.prisma.attendance.deleteMany({ where: key }),
      this.prisma.attendance.createMany({ data: attendances }),
    ]);
  }
}

/** SessionId → `sessions` 的複合主鍵 */
function keyOf(id: SessionId): { groupId: string; week: string } {
  return { groupId: id.groupId, week: id.week.toString() };
}

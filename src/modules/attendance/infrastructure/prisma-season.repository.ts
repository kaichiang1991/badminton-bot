import { SeasonRepository } from '../domain/ports/season.repository.js';
import { Season } from '../domain/season.js';
import { WeekOf } from '../domain/week-of.js';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service.js';
import { Injectable } from '@nestjs/common';
import { SeasonId } from '../domain/season-id.js';
import { PlayerId } from '../domain/player-id.js';

@Injectable()
export class PrismaSeasonRepository extends SeasonRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findCurrent(
    groupId: string,
    currentWeek: WeekOf,
  ): Promise<Season | null> {
    const rows = await this.prisma.season.findMany({
      where: {
        groupId,
      },
      include: {
        members: {
          orderBy: {
            position: 'asc',
          },
        },
      },
    });
    if (!rows.length) return null;

    const seasons = rows.map((row) =>
      Season.restore({
        id: SeasonId.of(row.id),
        count: row.count,
        firstWeek: WeekOf.parse(row.firstWeek),
        groupId,
        memberIds: row.members.map((member) => PlayerId.of(member.playerId)),
        pausedWeeks: row.pausedWeeks.map(WeekOf.parse),
      }),
    );

    return seasons.find((s) => !s.lastWeek.isBefore(currentWeek)) ?? null;
  }

  async save(season: Season): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.season.upsert({
        where: { id: season.id.value },
        create: {
          id: season.id.value,
          groupId: season.groupId,
          firstWeek: season.firstWeek.toString(),
          count: season.count,
          pausedWeeks: season.pausedWeeks.map((week) => week.toString()),
        },
        update: {
          firstWeek: season.firstWeek.toString(),
          count: season.count,
          pausedWeeks: season.pausedWeeks.map((week) => week.toString()),
        },
      }),
      this.prisma.seasonMember.deleteMany({
        where: { seasonId: season.id.value },
      }),
      this.prisma.seasonMember.createMany({
        data: season.memberIds.map((member, index) => ({
          seasonId: season.id.value,
          playerId: member.value,
          position: index,
        })),
      }),
    ]);
  }
}

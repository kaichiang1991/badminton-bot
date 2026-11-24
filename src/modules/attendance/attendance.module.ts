import { Module } from '@nestjs/common';
import { PLAYER_REPOSITORY } from './domain/player.repository.js';
import { SESSION_REPOSITORY } from './domain/session.repository.js';
import { InMemoryPlayerRepository } from './infrastructure/in-memory-player.repository.js';
import { InMemorySessionRepository } from './infrastructure/in-memory-session.repository.js';

/**
 * attendance context：球員（Player）與每週場次（Session）。
 * use case（Register / Cancel / GetWeeklyRoster）之後加在 application/，並在這裡 export。
 */
@Module({
  providers: [
    // 換資料庫時只改這兩行
    { provide: PLAYER_REPOSITORY, useClass: InMemoryPlayerRepository },
    { provide: SESSION_REPOSITORY, useClass: InMemorySessionRepository },
  ],
})
export class AttendanceModule {}

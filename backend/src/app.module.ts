import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import * as Joi from 'joi';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { ParalelosModule } from './paralelos/paralelos.module';
import { GamesModule } from './games/games.module';
import { MissionsModule } from './missions/missions.module';
import { GameSessionsModule } from './game-sessions/game-sessions.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AiModule } from './ai/ai.module';
import { DEFAULT_AI_MODEL } from './ai/ai.service';
import { QuestionsModule } from './questions/questions.module';
import { AchievementsModule } from './achievements/achievements.module';
import { ChatModule } from './chat/chat.module';
import { PusherModule } from './pusher/pusher.module';
import { AdaptaGModule } from './adapta-g/adapta-g.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { CsrfGuard } from './common/security/csrf.guard';
import { ThrottlingModule } from './common/throttling/throttling.module';
import { resolve } from 'path';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // One .env in the repository root, shared with the frontend. This folder
      // is two levels below it both in `src/` and in the built `dist/`.
      envFilePath: resolve(__dirname, '../../.env'),
      validationSchema: Joi.object({
        DATABASE_URL: Joi.string().required(),
        DIRECT_URL: Joi.string().optional(), // direct connection for migrations
        JWT_SECRET: Joi.string().min(32).required(),
        JWT_EXPIRES_IN: Joi.string().default('7d'),
        PORT: Joi.number().default(3000),
        NODE_ENV: Joi.string()
          .valid('development', 'production', 'test')
          .default('development'),
        // Required in production: it is the CORS allowlist.
        FRONTEND_URL: Joi.string().when('NODE_ENV', {
          is: 'production',
          then: Joi.required(),
          otherwise: Joi.optional(),
        }),
        // Optional: without a key only question generation and the chat model
        // are unavailable.
        AI_API_KEY: Joi.string().empty('').optional(),
        OPENAI_API_KEY: Joi.string().empty('').optional(), // old name, still read
        AI_API_URL: Joi.string()
          .uri()
          .empty('')
          .optional()
          .default('https://api.groq.com/openai/v1'),
        AI_MODEL: Joi.string().default(DEFAULT_AI_MODEL), // Override to swap models without code changes
        // Optional — when set, the AI flow persists question drafts between
        // /generate-questions and /save-questions for 30 min. Missing is fine
        // (drafts just won't survive a tab reload).
        REDIS_URL: Joi.string()
          .uri({ scheme: ['redis', 'rediss'] })
          .empty('')
          .optional(),
        PUSHER_APP_ID: Joi.string().empty('').optional(),
        PUSHER_KEY: Joi.string().empty('').optional(),
        PUSHER_SECRET: Joi.string().empty('').optional(),
        PUSHER_CLUSTER: Joi.string().empty('').optional(),
      })
        // Half a Pusher configuration is a mistake; none disables real time.
        .and('PUSHER_APP_ID', 'PUSHER_KEY', 'PUSHER_SECRET', 'PUSHER_CLUSTER'),
    }),
    ThrottlingModule,
    PrismaModule,
    AuthModule,
    ParalelosModule,
    GamesModule,
    MissionsModule,
    GameSessionsModule,
    NotificationsModule,
    AiModule,
    QuestionsModule,
    AchievementsModule,
    ChatModule,
    PusherModule,
    AdaptaGModule,
    DashboardModule,
  ],
  providers: [
    // Global double-submit CSRF guard. Runs on every request; safe methods
    // and handlers marked @SkipCsrf() (login, register) bypass it.
    { provide: APP_GUARD, useClass: CsrfGuard },
  ],
})
export class AppModule {}

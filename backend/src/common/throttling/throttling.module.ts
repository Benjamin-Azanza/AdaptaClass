import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ThrottlerModule, ThrottlerModuleOptions } from '@nestjs/throttler';
import Redis from 'ioredis';
import type { AuthenticatedRequest } from '../types/authenticated-request';
import { normalizeEmail } from '../normalize-email';
import { RedisThrottlerStorage } from './redis-throttler.storage';

const MINUTE = 60_000;
const AUTH_WINDOW = 15 * MINUTE;

// `req.ip` is the connection address: Express ignores X-Forwarded-For unless
// `trust proxy` is set, so a client cannot choose it. Behind a reverse proxy
// that setting is required, or everyone shares one address.
function accountTracker(req: Record<string, unknown>): string {
  const { ip, body } = req as { ip?: string; body?: { email?: unknown } };
  const email = body?.email;
  return `${ip}|${typeof email === 'string' ? normalizeEmail(email) : ''}`;
}

// Behind JwtAuthGuard. Per user, because a school shares one address.
function userTracker(req: Record<string, unknown>): string {
  return (req as unknown as AuthenticatedRequest).user.sub;
}

/** ThrottlerModule is global, so importing this once serves every guard. */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService): ThrottlerModuleOptions => {
        const base: ThrottlerModuleOptions = {
          throttlers: [
            { name: 'ai-generate', ttl: MINUTE, limit: 5 },
            { name: 'chat-ask', ttl: MINUTE, limit: 20 },
            // Listed before the address limit so that attempts blocked on one
            // account do not use up the budget of the whole network.
            {
              name: 'auth-account',
              ttl: AUTH_WINDOW,
              limit: 10,
              getTracker: accountTracker,
            },
            // Much higher: a school shares a single address.
            { name: 'auth-ip', ttl: AUTH_WINDOW, limit: 200 },
            // Classroom codes are short enough to guess without a limit.
            {
              name: 'join',
              ttl: AUTH_WINDOW,
              limit: 10,
              getTracker: userTracker,
            },
          ],
        };
        const url = config.get<string>('REDIS_URL');
        if (!url) return base;
        // Dedicated client so a slow throttler op cannot starve draft ops.
        // Lazy-connects on first use.
        const client = new Redis(url, {
          lazyConnect: true,
          maxRetriesPerRequest: 2,
          enableOfflineQueue: false,
        });
        client.on('error', () => {
          // The storage adapter already warns when an operation fails.
        });
        return { ...base, storage: new RedisThrottlerStorage(client) };
      },
    }),
  ],
})
export class ThrottlingModule {}

import { Injectable } from '@nestjs/common';
import { NamedThrottlerGuard } from '../common/throttling/named-throttler.guard';
import type { AuthenticatedRequest } from '../common/types/authenticated-request';

/**
 * Throttles `POST /chat/ask` per authenticated user (not IP) — same
 * tracker pattern as AiThrottlerGuard, but tied to the `chat-ask`
 * named throttler. 20 req/min is the user-facing ceiling for ANY chat
 * message; the LLM fallback path has its own tighter limiter
 * (LlmRateLimiterService) so unknown questions can't drain credits even
 * while the general bucket has headroom.
 */
@Injectable()
export class ChatThrottlerGuard extends NamedThrottlerGuard {
  protected readonly names = ['chat-ask'];

  protected getTracker(req: Record<string, any>): Promise<string> {
    const { user, ip } = req as Partial<AuthenticatedRequest>;
    const userId = user?.sub;
    if (typeof userId === 'string' && userId.length > 0) {
      return Promise.resolve(`user:${userId}`);
    }
    return Promise.resolve(`ip:${ip ?? 'unknown'}`);
  }
}

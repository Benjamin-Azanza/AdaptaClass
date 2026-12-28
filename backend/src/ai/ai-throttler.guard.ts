import { Injectable } from '@nestjs/common';
import { NamedThrottlerGuard } from '../common/throttling/named-throttler.guard';
import type { AuthenticatedRequest } from '../common/types/authenticated-request';

/**
 * Throttles `POST /ai/generate-questions` by authenticated userId rather than
 * IP, so a teacher hammering the LLM cannot dodge limits by switching
 * networks / VPNs, and shared-NAT classroom IPs are not collectively punished.
 *
 * Falls back to the default IP-based tracker when the request is somehow
 * unauthenticated (should not happen — the controller already guards with
 * JwtAuthGuard, but defense in depth).
 */
@Injectable()
export class AiThrottlerGuard extends NamedThrottlerGuard {
  protected readonly names = ['ai-generate'];

  protected getTracker(req: Record<string, any>): Promise<string> {
    const { user, ip } = req as Partial<AuthenticatedRequest>;
    const userId = user?.sub;
    if (typeof userId === 'string' && userId.length > 0) {
      return Promise.resolve(`user:${userId}`);
    }
    return Promise.resolve(`ip:${ip ?? 'unknown'}`);
  }
}

import { Injectable } from '@nestjs/common';
import { NamedThrottlerGuard } from '../common/throttling/named-throttler.guard';

/** Limits attempts to join a classroom by code. */
@Injectable()
export class JoinThrottlerGuard extends NamedThrottlerGuard {
  protected readonly names = ['join'];
  protected errorMessage =
    'Demasiados intentos con códigos. Espera unos minutos.';
}

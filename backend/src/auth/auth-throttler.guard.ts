import { Injectable } from '@nestjs/common';
import { NamedThrottlerGuard } from '../common/throttling/named-throttler.guard';

/** Limits sign-up and sign-in attempts per account and per address. */
@Injectable()
export class AuthThrottlerGuard extends NamedThrottlerGuard {
  protected readonly names = ['auth-account', 'auth-ip'];
  protected errorMessage =
    'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.';
}

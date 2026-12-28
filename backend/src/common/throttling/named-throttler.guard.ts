import { ThrottlerGuard } from '@nestjs/throttler';

/**
 * ThrottlerGuard applies every registered throttler to every route it guards.
 * Each subclass keeps only its own, so the limits do not leak between features.
 */
export abstract class NamedThrottlerGuard extends ThrottlerGuard {
  protected abstract readonly names: readonly string[];

  async onModuleInit(): Promise<void> {
    await super.onModuleInit();
    this.throttlers = this.throttlers.filter((t) =>
      this.names.includes(t.name!),
    );
  }
}

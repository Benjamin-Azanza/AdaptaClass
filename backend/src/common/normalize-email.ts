/** One spelling per account: sign-up, sign-in and rate limiting all use it. */
export const normalizeEmail = (email: string): string =>
  email.trim().toLowerCase();

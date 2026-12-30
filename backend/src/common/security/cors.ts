/**
 * Never reflect arbitrary origins: credentials are enabled. Production allows
 * only FRONTEND_URL (required there by the env validation); development also
 * allows localhost and private network addresses.
 */
export function corsOrigins(
  isProd: boolean,
  frontendUrl = '',
): (string | RegExp)[] {
  const allowlist = frontendUrl
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  if (isProd) return allowlist;

  // Anchored patterns with a fixed structure.
  /* eslint-disable security/detect-unsafe-regex */
  return [
    /^http:\/\/localhost(:\d+)?$/,
    /^http:\/\/127\.0\.0\.1(:\d+)?$/,
    /^http:\/\/10\.\d{1,3}\.\d{1,3}\.\d{1,3}(:\d+)?$/,
    /^http:\/\/192\.168\.\d{1,3}\.\d{1,3}(:\d+)?$/,
    /^http:\/\/172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}(:\d+)?$/,
    ...allowlist,
  ];
  /* eslint-enable security/detect-unsafe-regex */
}

import { isLocalDatabaseUrl } from '../../prisma/local-database';

/**
 * The integration tests truncate every table, so they only run against a local
 * database named *_test. URL parameters are refused because `?host=` overrides
 * the hostname in pg connection strings.
 */
export function assertDisposableDatabase(url: string): void {
  const { hostname, pathname, search } = new URL(url);
  if (!isLocalDatabaseUrl(url) || !pathname.endsWith('_test') || search) {
    throw new Error(
      `Refusing to run tests against ${hostname}${pathname}: a local database ending in _test, without URL parameters, is required.`,
    );
  }
}

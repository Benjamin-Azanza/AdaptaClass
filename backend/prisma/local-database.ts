const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** `?host=` is refused because it overrides the hostname in pg connection strings. */
export function isLocalDatabaseUrl(url: string | undefined): boolean {
  if (!url || !URL.canParse(url)) return false;
  const { hostname, searchParams } = new URL(url);
  return LOCAL_HOSTS.has(hostname) && !searchParams.has('host');
}

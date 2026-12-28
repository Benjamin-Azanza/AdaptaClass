/** Calendar day in Ecuador (UTC-5, no daylight saving) as YYYY-MM-DD. */
export const schoolDay = (date: Date): string =>
  new Date(date.getTime() - 5 * 3_600_000).toISOString().slice(0, 10);

import { spawnSync } from 'child_process';
import { resolve } from 'path';
import { createTestApp, resetDatabase } from './setup/app';

const seed = (env: Record<string, string> = {}) =>
  spawnSync('npx ts-node prisma/seed.ts', {
    cwd: resolve(__dirname, '..'),
    env: { ...process.env, ...env },
    encoding: 'utf8',
    shell: true,
  });

describe('seed', () => {
  it.each([
    'postgresql://u:p@db.example.invalid:5432/adapta',
    'postgresql://u:p@localhost:5432/adapta?host=db.example.invalid',
  ])(
    'refuses to run against %s',
    (url) => {
      const run = seed({ DATABASE_URL: url });

      expect(run.status).not.toBe(0);
      expect(run.stderr).toContain('only runs against a local database');
    },
    60_000,
  );

  it('creates the two teacher accounts in a local database', async () => {
    const ctx = await createTestApp();
    await resetDatabase(ctx.prisma);

    expect(seed().status).toBe(0);
    expect(await ctx.prisma.teacher.count()).toBe(2);

    await resetDatabase(ctx.prisma);
    await ctx.app.close();
  }, 120_000);
});

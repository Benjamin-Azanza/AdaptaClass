// Single check for the whole repo: node scripts/verify.mjs
// Needs Node and Docker. Set TEST_DATABASE_URL to use another local test database.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

const run = (dir, command) => {
  console.log(`\n▶ ${dir}: ${command}`);
  const { status } = spawnSync(command, { cwd: `${root}${dir}`, shell: true, stdio: 'inherit' });
  return status === 0;
};

// Without these two, every later result would be meaningless, so stop here.
const setup = [['.', 'npm ci']];
if (!process.env.TEST_DATABASE_URL) {
  setup.push(['.', 'docker compose --profile test up -d --wait db-test']);
}
for (const [dir, command] of setup) {
  if (!run(dir, command)) process.exit(1);
}

const checks = [
  ['backend', 'npx prisma generate'],
  ['backend', 'npm run lint'],
  ['backend', 'npm run typecheck'],
  ['backend', 'npm run build'],
  ['backend', 'npm test'],
  ['backend', 'npm run test:integration'],
  ['frontend', 'npm run lint'],
  ['frontend', 'npm run typecheck'],
  ['frontend', 'npm run build'],
];
// Run all of them so one failure does not hide the others.
const results = checks.map(([dir, command]) => ({ dir, command, ok: run(dir, command) }));

console.log('\n=== verify ===');
for (const { dir, command, ok } of results) console.log(`${ok ? 'PASS' : 'FAIL'}  ${dir}: ${command}`);
process.exit(results.every((r) => r.ok) ? 0 : 1);

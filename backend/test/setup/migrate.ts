// setupFiles do not run in globalSetup, so the environment is loaded here too.
import './env';
import { execSync } from 'child_process';
import { resolve } from 'path';

export default function migrate(): void {
  execSync('npx prisma migrate deploy', {
    cwd: resolve(__dirname, '../..'),
    stdio: 'inherit',
  });
}

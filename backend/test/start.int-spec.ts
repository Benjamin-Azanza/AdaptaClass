import { ChildProcess, spawn } from 'child_process';
import { resolve } from 'path';
import packageJson from '../package.json';

const PORT = 3987;

/** Runs the built application the way `npm run start:prod` does. */
describe('start:prod', () => {
  let server: ChildProcess;
  let output = '';

  beforeAll(() => {
    const [command, ...args] = packageJson.scripts['start:prod'].split(' ');
    server = spawn(command, args, {
      cwd: resolve(__dirname, '..'),
      env: {
        ...process.env,
        NODE_ENV: 'production',
        FRONTEND_URL: 'http://localhost:5173',
        PORT: String(PORT),
        // Only question generation needs a key: it must start without one.
        AI_API_KEY: '',
        OPENAI_API_KEY: '',
      },
    });
    server.stdout?.on('data', (chunk: Buffer) => (output += chunk.toString()));
    server.stderr?.on('data', (chunk: Buffer) => (output += chunk.toString()));
  });
  afterAll(() => {
    server.kill();
  });

  it('listens and answers requests (needs `npm run build` first)', async () => {
    const url = `http://127.0.0.1:${PORT}/api/auth/me`;
    let status: number | undefined;
    let cacheControl: string | null | undefined;
    for (let i = 0; i < 100 && !status && server.exitCode === null; i++) {
      await new Promise((done) => setTimeout(done, 200));
      const res = await fetch(url).catch(() => undefined);
      status = res?.status;
      cacheControl = res?.headers.get('cache-control');
    }

    expect({ status, output: status ? '' : output }).toEqual({
      status: 401,
      output: '',
    });
    expect(cacheControl).toBe('no-store');
  }, 30_000);
});

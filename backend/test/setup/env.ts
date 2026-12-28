import { assertDisposableDatabase } from './database';

const url =
  process.env.TEST_DATABASE_URL ??
  'postgresql://test:test@127.0.0.1:55432/adaptaclass_test';
assertDisposableDatabase(url);

// Both ConfigModule and prisma.config.ts read the repo-root .env, but neither
// overrides variables that already exist. Every one that could reach a real
// service is therefore set here, empty when the service must stay off.
Object.assign(process.env, {
  NODE_ENV: 'test',
  DATABASE_URL: url,
  DIRECT_URL: url,
  JWT_SECRET: 'test-only-secret-not-used-anywhere-else',
  JWT_EXPIRES_IN: '1h',
  AI_API_KEY: 'test-only-key',
  AI_API_URL: 'http://127.0.0.1:9/v1',
  OPENAI_API_KEY: 'test-only-key',
  REDIS_URL: '',
  REDIS_K_URL: '',
  PUSHER_APP_ID: '',
  PUSHER_KEY: '',
  PUSHER_SECRET: '',
  PUSHER_CLUSTER: '',
});

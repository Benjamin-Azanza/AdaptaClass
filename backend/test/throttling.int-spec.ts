import request from 'supertest';
import { createTestApp, resetDatabase } from './setup/app';
import { createUser, PASSWORD, signedIn } from './setup/users';

describe('rate limits', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;

  // A new app per test: the in-memory counters live as long as the app.
  beforeEach(async () => {
    ctx = await createTestApp();
    await resetDatabase(ctx.prisma);
  });
  afterEach(() => ctx.app.close());

  const server = () => ctx.app.getHttpServer();

  const login = (email: string, password = PASSWORD) =>
    request(server()).post('/api/auth/login').send({ email, password });

  it('blocks repeated sign-in attempts on one account', async () => {
    await createUser(ctx, 'a@example.test', 'STUDENT');
    for (let i = 0; i < 10; i++) {
      await login('a@example.test', 'incorrecta').expect(401);
    }

    await login('a@example.test').expect(429);
    await login(' A@EXAMPLE.test')
      .set('X-Forwarded-For', '203.0.113.7')
      .expect(429);
  });

  it('lets a classmate on the same network sign in', async () => {
    await createUser(ctx, 'b@example.test', 'STUDENT');
    // More blocked attempts than the whole network is allowed.
    for (let i = 0; i < 210; i++) {
      await login('a@example.test', 'incorrecta');
    }

    await login('b@example.test').expect(201);
  });

  it('caps the attempts from one address across accounts', async () => {
    for (let i = 0; i < 200; i++) {
      await login(`u${i}@example.test`).expect(401);
    }

    await login('u200@example.test').expect(429);
  });

  it('limits registration of one email', async () => {
    const register = () =>
      request(server())
        .post('/api/auth/register')
        .send({ nombre: 'A', email: 'a@example.test', password: PASSWORD });
    await register().expect(201);
    for (let i = 0; i < 9; i++) await register().expect(409);

    await register().expect(429);
  });

  it('allows 20 chat messages a minute', async () => {
    await createUser(ctx, 'a@example.test', 'STUDENT');
    const { post } = await signedIn(ctx, 'a@example.test');
    const ask = () =>
      post('/api/chat/ask').send({ message: 'cuanto XP tengo' });
    for (let i = 0; i < 20; i++) await ask().expect(201);

    await ask().expect(429);
  });

  it('allows 5 question generations a minute', async () => {
    await createUser(ctx, 't@example.test', 'TEACHER');
    const { post } = await signedIn(ctx, 't@example.test');
    const generate = () => post('/api/ai/generate-questions');
    for (let i = 0; i < 5; i++) await generate().expect(400);

    await generate().expect(429);
  });
});

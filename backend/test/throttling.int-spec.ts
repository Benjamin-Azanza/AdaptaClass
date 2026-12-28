import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { createTestApp, resetDatabase } from './setup/app';

const PASSWORD = 'Password123!';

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

  async function createUser(email: string, role: 'STUDENT' | 'TEACHER') {
    await ctx.prisma.user.create({
      data: {
        email,
        role,
        password_hash: await bcrypt.hash(PASSWORD, 10),
        ...(role === 'STUDENT'
          ? { student: { create: { nombre: 'Alumno' } } }
          : { teacher: { create: { nombre: 'Docente' } } }),
      },
    });
  }

  async function signedIn(email: string) {
    const agent = request.agent(server());
    const res = await agent
      .post('/api/auth/login')
      .send({ email, password: PASSWORD })
      .expect(201);
    const csrf = /csrf_token=([^;]+)/.exec(res.get('Set-Cookie')!.join())![1];
    return (path: string) => agent.post(path).set('X-CSRF-Token', csrf);
  }

  it('blocks repeated sign-in attempts on one account', async () => {
    await createUser('a@example.test', 'STUDENT');
    for (let i = 0; i < 10; i++) {
      await login('a@example.test', 'incorrecta').expect(401);
    }

    await login('a@example.test').expect(429);
    await login(' A@EXAMPLE.test')
      .set('X-Forwarded-For', '203.0.113.7')
      .expect(429);
  });

  it('lets a classmate on the same network sign in', async () => {
    await createUser('b@example.test', 'STUDENT');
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
    await createUser('a@example.test', 'STUDENT');
    const post = await signedIn('a@example.test');
    const ask = () =>
      post('/api/chat/ask').send({ message: 'cuanto XP tengo' });
    for (let i = 0; i < 20; i++) await ask().expect(201);

    await ask().expect(429);
  });

  it('allows 5 question generations a minute', async () => {
    await createUser('t@example.test', 'TEACHER');
    const post = await signedIn('t@example.test');
    const generate = () => post('/api/ai/generate-questions');
    for (let i = 0; i < 5; i++) await generate().expect(400);

    await generate().expect(429);
  });
});

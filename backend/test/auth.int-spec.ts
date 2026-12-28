import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { createTestApp, resetDatabase } from './setup/app';

describe('POST /api/auth/login', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(() => resetDatabase(ctx.prisma));
  afterAll(() => ctx.app.close());

  it('opens a session for a user stored in the database', async () => {
    await ctx.prisma.user.create({
      data: {
        email: 'docente@example.test',
        password_hash: await bcrypt.hash('Password123!', 10),
        role: 'TEACHER',
      },
    });

    const res = await request(ctx.app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'docente@example.test', password: 'Password123!' })
      .expect(201);

    expect(res.get('Set-Cookie')?.join()).toMatch(/access_token=.+HttpOnly/);
  });

  it('rejects an account that does not exist', async () => {
    await request(ctx.app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'nadie@example.test', password: 'Password123!' })
      .expect(401);
  });
});

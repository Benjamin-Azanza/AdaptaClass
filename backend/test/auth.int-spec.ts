import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { createTestApp, resetDatabase } from './setup/app';

const PASSWORD = 'Password123!';

describe('registration and sign-in', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(() => resetDatabase(ctx.prisma));
  afterAll(() => ctx.app.close());

  const register = (body: Record<string, unknown>) =>
    request(ctx.app.getHttpServer())
      .post('/api/auth/register')
      .send({ nombre: 'Alumno', password: PASSWORD, ...body });

  const login = (email: string, password = PASSWORD) =>
    request(ctx.app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password });

  it('opens a session for a stored account', async () => {
    await register({ email: 'a@example.test' }).expect(201);

    const res = await login('a@example.test').expect(201);

    expect(res.get('Set-Cookie')?.join()).toMatch(/access_token=.+HttpOnly/);
  });

  it('rejects an account that does not exist', async () => {
    await login('nadie@example.test').expect(401);
  });

  it('leaves an existing account untouched when its email is reused', async () => {
    await register({ email: 'a@example.test', nombre: 'Original' }).expect(201);

    const res = await register({
      email: 'a@example.test',
      nombre: 'Otro',
      password: 'OtraClave123!',
    }).expect(409);

    expect(res.get('Set-Cookie')).toBeUndefined();
    await login('a@example.test').expect(201);
    await login('a@example.test', 'OtraClave123!').expect(401);
    const students = await ctx.prisma.student.findMany();
    expect(students.map((s) => s.nombre)).toEqual(['Original']);
  });

  it('does not delete a teacher account when its email is registered', async () => {
    const teacher = await ctx.prisma.user.create({
      data: {
        email: 'docente@example.test',
        password_hash: await bcrypt.hash(PASSWORD, 10),
        role: 'TEACHER',
        teacher: { create: { nombre: 'Docente' } },
      },
    });

    await register({ email: 'docente@example.test' }).expect(409);

    const users = await ctx.prisma.user.findMany();
    expect(users.map((u) => [u.id, u.role])).toEqual([[teacher.id, 'TEACHER']]);
  });

  it('creates one account when the same email registers twice at once', async () => {
    const results = await Promise.all([
      register({ email: 'a@example.test' }),
      register({ email: 'a@example.test' }),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await ctx.prisma.user.count()).toBe(1);
  });

  it('treats spaces and capitals in an email as the same account', async () => {
    await register({ email: '  Ana@Example.TEST ' }).expect(201);

    await register({ email: 'ana@example.test' }).expect(409);
    await login(' ANA@example.test').expect(201);
    const user = await ctx.prisma.user.findFirstOrThrow();
    expect(user.email).toBe('ana@example.test');
  });

  it('only creates students', async () => {
    await register({ email: 'a@example.test', isDocente: true }).expect(400);
    expect(await ctx.prisma.user.count()).toBe(0);

    await register({ email: 'a@example.test' }).expect(201);
    const user = await ctx.prisma.user.findFirstOrThrow();
    expect(user.role).toBe('STUDENT');
  });
});

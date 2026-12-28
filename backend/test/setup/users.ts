import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { createTestApp } from './app';

export const PASSWORD = 'Password123!';
type Context = Awaited<ReturnType<typeof createTestApp>>;

export async function createUser(
  { prisma }: Context,
  email: string,
  role: 'STUDENT' | 'TEACHER',
) {
  return prisma.user.create({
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

/** Signs in and returns a client that sends the session and CSRF headers. */
export async function signedIn({ app }: Context, email: string) {
  const agent = request.agent(app.getHttpServer());
  const res = await agent
    .post('/api/auth/login')
    .send({ email, password: PASSWORD })
    .expect(201);
  const csrf = /csrf_token=([^;]+)/.exec(res.get('Set-Cookie')!.join())![1];
  return {
    get: (path: string) => agent.get(path),
    delete: (path: string) => agent.delete(path).set('X-CSRF-Token', csrf),
    post: (path: string) => agent.post(path).set('X-CSRF-Token', csrf),
    patch: (path: string) => agent.patch(path).set('X-CSRF-Token', csrf),
  };
}

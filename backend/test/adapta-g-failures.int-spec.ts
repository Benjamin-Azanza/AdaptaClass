import { AdaptaGRedisService } from '../src/adapta-g/adapta-g-redis.service';
import { createTestApp, resetDatabase } from './setup/app';
import { createUser, signedIn } from './setup/users';

type Client = Awaited<ReturnType<typeof signedIn>>;
type Mode = 'NORMAL' | 'DINERO';

/** Live rooms when PostgreSQL or Redis fail: nothing is reported as done. */
describe('live rooms when storage fails', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let teacher: Client;
  let student: Client;
  let studentId: string;
  let paraleloId: string;
  let run = 0;

  // Stands in for Redis, so that it can be made to fail.
  const stored = new Map<string, string>();
  const down = { get: false, set: false };
  const refused = () => Promise.reject(new Error('connection refused'));

  beforeAll(async () => {
    ctx = await createTestApp();
    // The client is private: replaced without going through the types.
    Object.assign(ctx.app.get(AdaptaGRedisService), {
      client: {
        get: (key: string) =>
          down.get ? refused() : Promise.resolve(stored.get(key) ?? null),
        set: (key: string, value: string) => {
          if (down.set) return refused();
          stored.set(key, value);
          return Promise.resolve('OK');
        },
        quit: () => Promise.resolve('OK'),
      },
    });
  });
  afterAll(() => ctx.app.close());

  beforeEach(async () => {
    down.get = down.set = false;
    jest.restoreAllMocks();
    ctx.pusher.triggerEvent.mockClear();
    await resetDatabase(ctx.prisma);
    run++;
    const t = await createUser(ctx, `t${run}@example.test`, 'TEACHER');
    const s = await createUser(ctx, `s${run}@example.test`, 'STUDENT');
    studentId = s.id;
    paraleloId = (
      await ctx.prisma.paralelo.create({
        data: {
          nombre: 'A',
          grado: 3,
          teacher_id: t.id,
          codigo_acceso: 'ABC123',
        },
      })
    ).id;
    await ctx.prisma.student.update({
      where: { user_id: s.id },
      data: { paralelo_id: paraleloId },
    });
    await ctx.prisma.game.create({
      data: {
        titulo: 'Juego',
        tema: 'General',
        tipo: 'CAMBIANTE',
        grado_min: 1,
        grado_max: 7,
        config_default: {},
      },
    });
    await ctx.prisma.question.create({
      data: {
        teacher_id: t.id,
        paralelo_id: paraleloId,
        tema: 'General',
        texto: '¿2 + 2?',
        opciones: ['1', '2', '3', '4'],
        respuesta_correcta: '4',
      },
    });
    teacher = await signedIn(ctx, `t${run}@example.test`);
    student = await signedIn(ctx, `s${run}@example.test`);
  });

  const createRoom = async (mode: Mode) =>
    (
      (
        await teacher
          .post('/api/adapta-g/create')
          .send({ paraleloId, questionCount: 1, mode })
          .expect(201)
      ).body as { pin: string }
    ).pin;

  const playingRoom = async (mode: Mode) => {
    const pin = await createRoom(mode);
    await student.post(`/api/adapta-g/${pin}/join`).expect(201);
    await teacher.post(`/api/adapta-g/${pin}/start-question`).expect(201);
    ctx.pusher.triggerEvent.mockClear();
    return pin;
  };

  const answer = (pin: string, answerIndex = 3) =>
    student.post(`/api/adapta-g/${pin}/answer`).send({ answerIndex });

  const player = async (pin: string) =>
    (
      (await teacher.get(`/api/adapta-g/${pin}`).expect(200)).body as {
        players: Record<string, { score: number; money: number }>;
      }
    ).players[studentId];

  const attempts = () => ctx.prisma.questionAttempt.count();

  describe.each<Mode>(['NORMAL', 'DINERO'])('answering in %s mode', (mode) => {
    const points = async (pin: string) => {
      const p = await player(pin);
      return mode === 'DINERO' ? p.money : p.score;
    };

    it('gives no points when the answer cannot be saved', async () => {
      const pin = await playingRoom(mode);
      jest
        .spyOn(ctx.prisma, '$transaction')
        .mockRejectedValueOnce(new Error('database down'));

      await answer(pin).expect(503);
      expect(await points(pin)).toBe(0);
      expect(ctx.pusher.triggerEvent).not.toHaveBeenCalled();

      await answer(pin).expect(201);
      expect(await points(pin)).toBeGreaterThan(0);
      expect(await attempts()).toBe(1);
    });

    it('can be retried when the room cannot be saved', async () => {
      const pin = await playingRoom(mode);
      down.set = true;
      await answer(pin).expect(503);
      expect(ctx.pusher.triggerEvent).not.toHaveBeenCalled();
      down.set = false;
      expect(await points(pin)).toBe(0);

      await answer(pin).expect(201);
      expect(await points(pin)).toBeGreaterThan(0);
      expect(await attempts()).toBe(1);
    });

    // Otherwise a failed save would allow a second guess.
    it('keeps the first answer that was stored', async () => {
      const pin = await playingRoom(mode);
      down.set = true;
      await answer(pin, 0).expect(503);
      down.set = false;

      const res = await answer(pin, 3).expect(201);
      expect(res.body).toMatchObject({ correct: false });
      expect(await points(pin)).toBe(0);
      expect(await attempts()).toBe(1);
    });
  });

  it('answers 503, not 404, when the room cannot be read', async () => {
    const pin = await createRoom('NORMAL');
    down.get = true;
    await teacher.get(`/api/adapta-g/${pin}`).expect(503);
    await student.post(`/api/adapta-g/${pin}/join`).expect(503);
  });

  it('answers 503 when a new room cannot be saved', async () => {
    down.set = true;
    await teacher
      .post('/api/adapta-g/create')
      .send({ paraleloId, questionCount: 1 })
      .expect(503);
  });

  it('does not join a player whose session cannot be created', async () => {
    const pin = await createRoom('NORMAL');
    jest
      .spyOn(ctx.prisma.gameSession, 'create')
      .mockRejectedValueOnce(new Error('database down'));

    await student.post(`/api/adapta-g/${pin}/join`).expect(503);
    expect(await player(pin).catch(() => undefined)).toBeUndefined();
    expect(ctx.pusher.triggerEvent).not.toHaveBeenCalled();

    await student.post(`/api/adapta-g/${pin}/join`).expect(201);
    expect(await ctx.prisma.gameSession.count()).toBe(1);
  });
});

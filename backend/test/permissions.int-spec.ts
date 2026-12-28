import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { createTestApp, resetDatabase } from './setup/app';

type Context = Awaited<ReturnType<typeof createTestApp>>;
type Role = 'STUDENT' | 'TEACHER' | 'ADMIN';
type Method = 'get' | 'post' | 'patch' | 'delete';
/** Who may call a route. 'public' needs no session. */
type Access = 'public' | 'session' | Role[];

const S: Role[] = ['STUDENT'];
const T: Role[] = ['TEACHER'];
const BOTH: Role[] = ['TEACHER', 'STUDENT'];

/** Every route of the API. A new one must be added here, or the suite fails. */
const ROUTES: [Method, string, Access][] = [
  ['post', '/auth/register', 'public'],
  ['post', '/auth/login', 'public'],
  ['post', '/auth/logout', 'public'],
  ['get', '/auth/me', 'session'],
  ['get', '/games', 'session'],
  ['get', '/games/:id/questions', 'session'],
  ['get', '/achievements/my', S],
  ['get', '/adapta-g/:pin', BOTH],
  ['post', '/adapta-g/pusher-auth', BOTH],
  ['post', '/adapta-g/create', T],
  ['post', '/adapta-g/:pin/join', S],
  ['post', '/adapta-g/:pin/start-minigame', T],
  ['post', '/adapta-g/:pin/minigame-tick', S],
  ['post', '/adapta-g/:pin/start-question', T],
  ['post', '/adapta-g/:pin/answer', S],
  ['post', '/ai/generate-questions', T],
  ['post', '/ai/save-questions', T],
  ['get', '/chat/config', S],
  ['post', '/chat/ask', S],
  ['get', '/dashboard/teacher', T],
  ['get', '/dashboard/admin', ['ADMIN']],
  ['post', '/game-sessions', S],
  ['get', '/game-sessions/:id', S],
  ['post', '/game-sessions/:id/heartbeat', S],
  ['post', '/game-sessions/:id/attempt', S],
  ['post', '/missions', T],
  ['get', '/missions/my', S],
  ['get', '/missions', T],
  ['get', '/missions/:id/progress', T],
  ['delete', '/missions/:id', T],
  ['get', '/notifications/pending', S],
  ['patch', '/notifications/:id/read', S],
  ['post', '/paralelos', T],
  ['post', '/paralelos/join', S],
  ['post', '/paralelos/leave', S],
  ['get', '/paralelos', T],
  ['get', '/paralelos/:id', T],
  ['get', '/paralelos/:id/ranking', BOTH],
  ['patch', '/paralelos/:id/rotate-code', T],
  ['get', '/paralelos/:id/chatbot-config', T],
  ['patch', '/paralelos/:id/chatbot-config', T],
  ['get', '/question-sources', T],
  ['get', '/temas', T],
  ['get', '/questions', T],
  ['patch', '/questions/:id', T],
  ['delete', '/questions/:id', T],
];

describe('permissions', () => {
  let ctx: Context;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(() => resetDatabase(ctx.prisma));
  afterAll(() => ctx.app.close());

  interface Actor {
    id: string;
    email: string;
    role: Role;
  }

  /** A signed-in client, without spending sign-in attempts. */
  function as(actor: Actor | null) {
    const token = actor
      ? ctx.app
          .get(JwtService, { strict: false })
          .sign({ sub: actor.id, email: actor.email, role: actor.role })
      : '';
    return (method: Method, path: string, body?: object) => {
      const req = request(ctx.app.getHttpServer())
        [method](`/api${path}`)
        .set('Cookie', `csrf_token=t; access_token=${token}`)
        .set('X-CSRF-Token', 't');
      return body ? req.send(body) : req;
    };
  }

  it('classifies every route of the application', () => {
    const { router } = ctx.app.getHttpAdapter().getInstance() as {
      router: {
        stack: {
          route?: { path: string; methods: Record<string, boolean> };
        }[];
      };
    };
    const registered = router.stack.flatMap(({ route }) =>
      route ? Object.keys(route.methods).map((m) => `${m} ${route.path}`) : [],
    );

    expect(registered.sort()).toEqual(
      ROUTES.map(([method, path]) => `${method} /api${path}`).sort(),
    );
  });

  it.each(ROUTES.filter(([, , access]) => access !== 'public'))(
    '%s %s requires a session',
    async (method, path) => {
      await as(null)(method, path).expect(401);
    },
  );

  const byRole = ROUTES.flatMap(([method, path, access]) =>
    Array.isArray(access)
      ? (['STUDENT', 'TEACHER', 'ADMIN'] as const)
          .filter((role) => !access.includes(role))
          .map((role) => [method, path, role] as const)
      : [],
  );

  it.each(byRole)('%s %s rejects a %s', async (method, path, role) => {
    await as({ id: 'nobody', email: 'x@example.test', role })(
      method,
      path,
    ).expect(403);
  });

  async function createActor(name: string, role: Role): Promise<Actor> {
    const user = await ctx.prisma.user.create({
      data: {
        email: `${name}@example.test`,
        password_hash: 'not-used',
        role,
        ...(role === 'STUDENT'
          ? { student: { create: { nombre: name } } }
          : { teacher: { create: { nombre: name } } }),
      },
    });
    return { id: user.id, email: user.email, role };
  }

  /** A classroom with its teacher, a student and one of each resource. */
  async function createSchool(tag: string) {
    const teacher = await createActor(`teacher-${tag}`, 'TEACHER');
    const student = await createActor(`student-${tag}`, 'STUDENT');
    const paralelo = await ctx.prisma.paralelo.create({
      data: {
        nombre: tag,
        grado: 3,
        teacher_id: teacher.id,
        codigo_acceso: `CODE${tag}`,
      },
    });
    await ctx.prisma.student.update({
      where: { user_id: student.id },
      data: { paralelo_id: paralelo.id },
    });
    const question = await ctx.prisma.question.create({
      data: {
        teacher_id: teacher.id,
        texto: `Pregunta ${tag}`,
        opciones: ['1', '2', '3', '4'],
        respuesta_correcta: '1',
      },
    });
    const game = await ctx.prisma.game.create({
      data: {
        titulo: `Juego ${tag}`,
        tema: 'General',
        tipo: 'CAMBIANTE',
        grado_min: 1,
        grado_max: 7,
        config_default: {},
      },
    });
    const session = await ctx.prisma.gameSession.create({
      data: { student_id: student.id, game_id: game.id },
    });
    const mission = await ctx.prisma.mission.create({
      data: {
        paralelo_id: paralelo.id,
        tipo: 'PLAY_TIME',
        goal_value: 5,
        fecha_limite: new Date(Date.now() + 86_400_000),
        created_by: teacher.id,
      },
    });
    const notification = await ctx.prisma.notification.create({
      data: { student_id: student.id, mission_id: mission.id, mensaje: 'x' },
    });
    return {
      teacher,
      student,
      paralelo,
      question,
      game,
      session,
      mission,
      notification,
    };
  }
  type School = Awaited<ReturnType<typeof createSchool>>;

  const newMission = (s: School) => ({
    paralelo_id: s.paralelo.id,
    tipo: 'PLAY_TIME',
    goal_value: 5,
    fecha_limite: new Date(Date.now() + 86_400_000).toISOString(),
  });

  /**
   * Resources of one school, requested first by the same role of another
   * school (denied) and then by their owner (allowed).
   */
  const OWNED: [
    string,
    'teacher' | 'student',
    Method,
    (s: School) => string,
    ((s: School) => object)?,
  ][] = [
    ['classroom', 'teacher', 'get', (s) => `/paralelos/${s.paralelo.id}`],
    [
      'teacher ranking',
      'teacher',
      'get',
      (s) => `/paralelos/${s.paralelo.id}/ranking`,
    ],
    [
      'student ranking',
      'student',
      'get',
      (s) => `/paralelos/${s.paralelo.id}/ranking`,
    ],
    [
      'access code',
      'teacher',
      'patch',
      (s) => `/paralelos/${s.paralelo.id}/rotate-code`,
    ],
    [
      'chatbot settings',
      'teacher',
      'get',
      (s) => `/paralelos/${s.paralelo.id}/chatbot-config`,
    ],
    [
      'chatbot update',
      'teacher',
      'patch',
      (s) => `/paralelos/${s.paralelo.id}/chatbot-config`,
      () => ({ chatbot_enabled: false }),
    ],
    [
      'classroom metrics',
      'teacher',
      'get',
      (s) => `/dashboard/teacher?paraleloId=${s.paralelo.id}`,
    ],
    ['new mission', 'teacher', 'post', () => '/missions', newMission],
    [
      'mission progress',
      'teacher',
      'get',
      (s) => `/missions/${s.mission.id}/progress`,
    ],
    [
      'mission removal',
      'teacher',
      'delete',
      (s) => `/missions/${s.mission.id}`,
    ],
    [
      'question edit',
      'teacher',
      'patch',
      (s) => `/questions/${s.question.id}`,
      () => ({ texto: 'Editada' }),
    ],
    [
      'question removal',
      'teacher',
      'delete',
      (s) => `/questions/${s.question.id}`,
    ],
    ['game session', 'student', 'get', (s) => `/game-sessions/${s.session.id}`],
    [
      'heartbeat',
      'student',
      'post',
      (s) => `/game-sessions/${s.session.id}/heartbeat`,
      () => ({ played_minutes: 0.5 }),
    ],
    [
      'answer',
      'student',
      'post',
      (s) => `/game-sessions/${s.session.id}/attempt`,
      (s) => ({ question_id: s.question.id, answer: '1' }),
    ],
    [
      'notification',
      'student',
      'patch',
      (s) => `/notifications/${s.notification.id}/read`,
    ],
  ];

  it.each(OWNED)(
    'keeps the %s to its owner',
    // Rest parameter: with named ones Jest passes `done` for a missing body.
    async (...[, who, method, path, body]: (typeof OWNED)[number]) => {
      const mine = await createSchool('A');
      const theirs = await createSchool('B');

      const denied = await as(theirs[who])(method, path(mine), body?.(mine));
      expect([403, 404]).toContain(denied.status);

      const allowed = await as(mine[who])(method, path(mine), body?.(mine));
      expect([200, 201]).toContain(allowed.status);
    },
  );

  it('rejects an answer to a question of another teacher', async () => {
    const mine = await createSchool('A');
    const theirs = await createSchool('B');

    await as(mine.student)(
      'post',
      `/game-sessions/${mine.session.id}/attempt`,
      { question_id: theirs.question.id, answer: '1' },
    ).expect(404);

    expect(await ctx.prisma.questionAttempt.count()).toBe(0);
  });

  it('does not send password hashes with the classrooms', async () => {
    const mine = await createSchool('A');

    const res = await as(mine.teacher)('get', '/paralelos').expect(200);

    expect(JSON.stringify(res.body)).not.toContain('not-used');
  });

  it.each([
    '/missions?paralelo_id=a&paralelo_id=b',
    '/dashboard/teacher?paraleloId=a&paraleloId=b',
    '/questions?tema=a&tema=b',
  ])('rejects the malformed query %s', async (path) => {
    const { teacher } = await createSchool('A');

    await as(teacher)('get', path).expect(400);
  });

  describe('Adapta-G rooms', () => {
    let mine: School;
    let theirs: School;
    let pin: string;

    beforeEach(async () => {
      mine = await createSchool('A');
      theirs = await createSchool('B');
      const res = await as(mine.teacher)('post', '/adapta-g/create', {
        questionCount: 1,
        miniGameRoute: '/games/x',
      }).expect(201);
      pin = (res.body as { pin: string }).pin;
    });

    const join = (student: Actor) =>
      as(student)('post', `/adapta-g/${pin}/join`);
    const state = (actor: Actor) => as(actor)('get', `/adapta-g/${pin}`);
    const channelAuth = (actor: Actor) =>
      as(actor)('post', '/adapta-g/pusher-auth', {
        socket_id: '1234.5678',
        channel_name: `private-room-${pin}`,
      });

    it('only lets students of the teacher join', async () => {
      await join(theirs.student).expect(404);
      await join(mine.student).expect(201);
    });

    it('only shows the room to its teacher and its players', async () => {
      await state(mine.student).expect(404);
      await state(theirs.teacher).expect(404);
      await state(theirs.student).expect(404);

      await state(mine.teacher).expect(200);
      await join(mine.student).expect(201);
      await state(mine.student).expect(200);
    });

    it('only opens the live channel to its teacher and its players', async () => {
      await channelAuth(theirs.teacher).expect(404);
      await channelAuth(mine.student).expect(404);

      await channelAuth(mine.teacher).expect(201);
      await join(mine.student).expect(201);
      await channelAuth(mine.student).expect(201);
      expect(ctx.pusher.authorizeChannel).toHaveBeenLastCalledWith(
        '1234.5678',
        `private-room-${pin}`,
      );
    });

    it('announces players by name, not by email', async () => {
      await join(mine.student).expect(201);

      expect(ctx.pusher.triggerEvent).toHaveBeenLastCalledWith(
        `private-room-${pin}`,
        'player-joined',
        expect.objectContaining({ name: 'student-A' }),
      );
    });

    it('only lets its teacher run the room', async () => {
      for (const step of ['start-minigame', 'start-question']) {
        await as(theirs.teacher)('post', `/adapta-g/${pin}/${step}`).expect(
          404,
        );
        await as(mine.teacher)('post', `/adapta-g/${pin}/${step}`).expect(201);
      }
    });

    it('only takes points and answers from players', async () => {
      await join(mine.student).expect(201);
      const tick = { question_id: mine.question.id, answer: '1' };
      const send = (actor: Actor, step: string, body: object) =>
        as(actor)('post', `/adapta-g/${pin}/${step}`, body);
      await as(mine.teacher)('post', `/adapta-g/${pin}/start-minigame`);

      await send(theirs.student, 'minigame-tick', tick).expect(404);
      await send(mine.student, 'minigame-tick', tick).expect(201);

      await as(mine.teacher)('post', `/adapta-g/${pin}/start-question`);
      await send(theirs.student, 'answer', { answerIndex: 0 }).expect(404);
      await send(mine.student, 'answer', { answerIndex: 0 }).expect(201);
    });

    it.each([
      ['minigame-tick', { points: 100 }],
      ['minigame-tick', { question_id: 'no', answer: 'x'.repeat(201) }],
      ['answer', { answerIndex: 4 }],
      ['answer', {}],
    ])('rejects %s with %j', async (step, body) => {
      await join(mine.student).expect(201);

      await as(mine.student)('post', `/adapta-g/${pin}/${step}`, body).expect(
        400,
      );
    });

    it.each([
      {},
      { questionCount: '5' },
      { questionCount: 5, mode: 'OTHER' },
      { questionCount: 5, extra: true },
    ])('rejects a room with %j', async (body) => {
      await as(mine.teacher)('post', '/adapta-g/create', body).expect(400);
    });
  });
});

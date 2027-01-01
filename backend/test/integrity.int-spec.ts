import { createTestApp, resetDatabase } from './setup/app';
import { createUser, signedIn } from './setup/users';

type Client = Awaited<ReturnType<typeof signedIn>>;

describe('scores cannot be made up', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let teacher: Client;
  let student: Client;
  let ids: {
    teacher: string;
    student: string;
    paralelo: string;
    game: string;
    question: string;
  };

  // A new account per test: sign-in attempts are limited per account.
  let run = 0;
  let email: string;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(() => ctx.app.close());

  beforeEach(async () => {
    await resetDatabase(ctx.prisma);
    run++;
    const t = await createUser(ctx, `teacher${run}@example.test`, 'TEACHER');
    email = `student${run}@example.test`;
    const s = await createUser(ctx, email, 'STUDENT');
    const paralelo = await ctx.prisma.paralelo.create({
      data: {
        nombre: 'A',
        grado: 3,
        teacher_id: t.id,
        codigo_acceso: 'ABC123',
      },
    });
    await ctx.prisma.student.update({
      where: { user_id: s.id },
      data: { paralelo_id: paralelo.id },
    });
    const game = await ctx.prisma.game.create({
      data: {
        titulo: 'Juego',
        tema: 'General',
        tipo: 'CAMBIANTE',
        grado_min: 1,
        grado_max: 7,
        config_default: {},
      },
    });
    const question = await ctx.prisma.question.create({
      data: {
        teacher_id: t.id,
        paralelo_id: paralelo.id,
        tema: 'General',
        texto: '¿2 + 2?',
        opciones: ['1', '2', '3', '4'],
        respuesta_correcta: '4',
      },
    });
    ids = {
      teacher: t.id,
      student: s.id,
      paralelo: paralelo.id,
      game: game.id,
      question: question.id,
    };
    teacher = await signedIn(ctx, `teacher${run}@example.test`);
    student = await signedIn(ctx, email);
  });

  const xp = async () =>
    (
      await ctx.prisma.student.findUniqueOrThrow({
        where: { user_id: ids.student },
      })
    ).puntos_xp;

  const mission = (tipo: 'ANSWER_CORRECT' | 'PLAY_TIME', goal: number) =>
    ctx.prisma.mission.create({
      data: {
        paralelo_id: ids.paralelo,
        created_by: ids.teacher,
        tipo,
        goal_value: goal,
        xp_reward: 50,
        fecha_limite: new Date(Date.now() + 86_400_000),
      },
    });

  const progress = async () =>
    Number(
      (await ctx.prisma.studentMissionProgress.findFirstOrThrow())
        .current_value,
    );

  const session = async () =>
    (
      (
        await student
          .post('/api/game-sessions')
          .send({ game_id: ids.game })
          .expect(201)
      ).body as { id: string }
    ).id;

  const answer = (sessionId: string, value: string) =>
    student
      .post(`/api/game-sessions/${sessionId}/attempt`)
      .send({ question_id: ids.question, answer: value });

  describe('answers', () => {
    it('are graded by the server', async () => {
      const id = await session();
      expect((await answer(id, '1').expect(201)).body).toMatchObject({
        correcta: false,
      });
      expect((await answer(id, '4').expect(201)).body).toMatchObject({
        correcta: true,
      });
    });

    it('cannot be declared correct by the client', async () => {
      await student
        .post(`/api/game-sessions/${await session()}/attempt`)
        .send({ question_id: ids.question, correcta: true })
        .expect(400);
    });

    it('count once a day per question', async () => {
      await mission('ANSWER_CORRECT', 5);
      const id = await session();
      for (let i = 0; i < 3; i++) await answer(id, '4').expect(201);
      expect(await progress()).toBe(1);

      await ctx.prisma.questionAttempt.updateMany({
        data: { answered_at: new Date(Date.now() - 86_400_000) },
      });
      await ctx.prisma.mission.updateMany({
        data: { created_at: new Date(Date.now() - 3 * 86_400_000) },
      });
      await answer(id, '4').expect(201);
      expect(await progress()).toBe(2);
    });
  });

  describe('play time', () => {
    const beat = (id: string, minutes: number) =>
      student
        .post(`/api/game-sessions/${id}/heartbeat`)
        .send({ played_minutes: minutes });

    const startedMinutesAgo = (minutes: number) =>
      ctx.prisma.gameSession.updateMany({
        data: { started_at: new Date(Date.now() - minutes * 60_000) },
      });

    const total = async () =>
      (await ctx.prisma.gameSession.findMany()).reduce(
        (sum, s) => sum + Number(s.minutos_jugados),
        0,
      );

    it('cannot exceed the time since the session started', async () => {
      const id = await session();
      await startedMinutesAgo(0.5);
      await beat(id, 500).expect(201);
      expect(await total()).toBeLessThan(0.6);
      expect(await total()).toBeGreaterThan(0.4);
    });

    // A beat stands for at most a minute, however long the tab was left open.
    it.each([5, 18])(
      'does not count %i idle hours reported in one beat',
      async (hours) => {
        const id = await session();
        await startedMinutesAgo(hours * 60);
        await beat(id, 9999).expect(201);
        expect(await total()).toBe(1);
      },
    );

    it('adds up consecutive normal beats', async () => {
      const id = await session();
      await startedMinutesAgo(10);
      await ctx.prisma.student.update({
        where: { user_id: ids.student },
        data: { tiempo_contado_hasta: new Date(Date.now() - 30_000) },
      });
      await beat(id, 0.5).expect(201);
      await ctx.prisma.student.update({
        where: { user_id: ids.student },
        data: { tiempo_contado_hasta: new Date(Date.now() - 30_000) },
      });
      await beat(id, 0.5).expect(201);
      expect(await total()).toBe(1);
    });

    it('stops at the most a session can hold', async () => {
      const id = await session();
      await startedMinutesAgo(2000);
      await ctx.prisma.gameSession.update({
        where: { id },
        data: { minutos_jugados: 999.9 },
      });
      await beat(id, 0.5).expect(201);
      expect(await total()).toBe(999.99);
    });

    it('is not multiplied by parallel sessions', async () => {
      const sessions = [await session(), await session(), await session()];
      await startedMinutesAgo(2);
      await Promise.all(sessions.map((id) => beat(id, 2).expect(201)));
      await beat(sessions[0], 2).expect(201);
      expect(await total()).toBeLessThan(1.1);
    });
  });

  describe('played sessions', () => {
    let other: string;

    beforeEach(async () => {
      other = (
        await ctx.prisma.game.create({
          data: {
            titulo: 'Otro',
            tema: 'General',
            tipo: 'CAMBIANTE',
            grado_min: 1,
            grado_max: 7,
            config_default: {},
          },
        })
      ).id;
      await ctx.prisma.achievement.create({
        data: {
          codigo: 'FIRST_PLAY',
          nombre: 'Primer paso',
          descripcion: 'x',
          icon: 'x',
          xp_reward: 10,
        },
      });
    });

    const stored = (
      game_id: string,
      activity: { minutos_jugados?: number; preguntas_intentadas?: number },
    ) =>
      ctx.prisma.gameSession.create({
        data: { student_id: ids.student, game_id, ...activity },
      });

    const distinctGames = async () => {
      await ctx.prisma.mission.create({
        data: {
          paralelo_id: ids.paralelo,
          created_by: ids.teacher,
          tipo: 'PLAY_DISTINCT',
          goal_value: 5,
          fecha_limite: new Date(Date.now() + 86_400_000),
          created_at: new Date(Date.now() - 60_000),
        },
      });
      await student.get('/api/missions/my').expect(200);
      return progress();
    };

    const firstPlay = async () => {
      await student.get('/api/achievements/my').expect(200);
      return ctx.prisma.studentAchievement.count();
    };

    it('does not count sessions that were only opened', async () => {
      await stored(ids.game, {});
      await stored(other, {});
      expect(await distinctGames()).toBe(0);
      expect(await firstPlay()).toBe(0);
    });

    it.each([
      ['an answer', { preguntas_intentadas: 1 }],
      ['play time', { minutos_jugados: 0.5 }],
    ])('counts a session with %s', async (_, activity) => {
      await stored(ids.game, activity);
      await stored(other, {});
      expect(await distinctGames()).toBe(1);
      expect(await firstPlay()).toBe(1);
    });

    it('counts the same game once', async () => {
      await stored(ids.game, { minutos_jugados: 0.5 });
      await stored(ids.game, { preguntas_intentadas: 1 });
      expect(await distinctGames()).toBe(1);
    });
  });

  describe('starting a session', () => {
    it('answers 404 for a game that does not exist', async () => {
      await student
        .post('/api/game-sessions')
        .send({ game_id: '00000000-0000-4000-8000-000000000000' })
        .expect(404);
      expect(await ctx.prisma.gameSession.count()).toBe(0);
    });
  });

  describe('rewards', () => {
    it('are paid once when requests arrive together', async () => {
      await mission('ANSWER_CORRECT', 1);
      const id = await session();
      const before = await xp();
      await Promise.all(
        Array.from({ length: 8 }, () => answer(id, '4').expect(201)),
      );
      expect((await xp()) - before).toBe(50);
      expect(await ctx.prisma.notification.count()).toBe(1);
      const s = await ctx.prisma.gameSession.findUniqueOrThrow({
        where: { id },
      });
      expect(s.preguntas_intentadas).toBe(8);
    });
  });

  describe('daily login bonus', () => {
    it('is paid once when logins arrive together', async () => {
      await ctx.prisma.student.update({
        where: { user_id: ids.student },
        data: {
          last_login_date: new Date(Date.now() - 2 * 86_400_000),
          puntos_xp: 0,
        },
      });
      await Promise.all(Array.from({ length: 5 }, () => signedIn(ctx, email)));
      expect(await xp()).toBe(10);
    });
  });

  describe('live rooms', () => {
    const createRoom = async (body: object) =>
      (
        (
          await teacher
            .post('/api/adapta-g/create')
            .send({ paraleloId: ids.paralelo, ...body })
            .expect(201)
        ).body as { pin: string }
      ).pin;

    const state = async (pin: string) =>
      (await teacher.get(`/api/adapta-g/${pin}`).expect(200)).body as {
        players: Record<string, { score: number }>;
        answeredBy: string[];
      };

    it('computes minigame points itself, once per question', async () => {
      const pin = await createRoom({
        questionCount: 0,
        gameQuestionCount: 1,
        miniGameRoute: '/x',
      });
      await student.post(`/api/adapta-g/${pin}/join`).expect(201);
      await teacher.post(`/api/adapta-g/${pin}/start-minigame`).expect(201);
      const tick = (body: object) =>
        student.post(`/api/adapta-g/${pin}/minigame-tick`).send(body);

      await tick({ points: 100 }).expect(400);
      await tick({ question_id: ids.question, answer: '1' }).expect(201);
      await Promise.all(
        Array.from({ length: 5 }, () =>
          tick({ question_id: ids.question, answer: '4' }).expect(201),
        ),
      );
      expect((await state(pin)).players[ids.student].score).toBe(100);
    });

    it('takes one answer per question even when sent together', async () => {
      const pin = await createRoom({ questionCount: 1 });
      await student.post(`/api/adapta-g/${pin}/join`).expect(201);
      await teacher.post(`/api/adapta-g/${pin}/start-question`).expect(201);
      const results = await Promise.all(
        Array.from({ length: 6 }, () =>
          student.post(`/api/adapta-g/${pin}/answer`).send({ answerIndex: 3 }),
        ),
      );
      expect(results.filter((r) => r.status === 201)).toHaveLength(1);
      expect((await state(pin)).answeredBy).toHaveLength(1);
      expect(await ctx.prisma.questionAttempt.count()).toBe(1);
    });
  });

  it('shows evening answers on the school day they were given', async () => {
    const session = await ctx.prisma.gameSession.create({
      data: { student_id: ids.student, game_id: ids.game },
    });
    await ctx.prisma.questionAttempt.create({
      data: {
        student_id: ids.student,
        question_id: ids.question,
        game_session_id: session.id,
        correcta: true,
        // 21:00 on June 1st in Ecuador.
        answered_at: new Date('2026-06-02T02:00:00Z'),
      },
    });

    const res = await teacher.get('/api/dashboard/teacher').expect(200);

    expect(res.body).toMatchObject({ evolucion: [{ fecha: '2026-06-01' }] });
  });

  describe('other limits', () => {
    it('rejects a mission deadline that is not a date', async () => {
      await teacher
        .post('/api/missions')
        .send({
          paralelo_id: ids.paralelo,
          tipo: 'PLAY_TIME',
          goal_value: 1,
          fecha_limite: 'mañana',
        })
        .expect(400);
    });

    it('stops guessing classroom codes', async () => {
      const statuses: number[] = [];
      for (let i = 0; i < 12; i++) {
        const res = await student
          .post('/api/paralelos/join')
          .send({ codigo_acceso: `ZZZZ${10 + i}` });
        statuses.push(res.status);
      }
      expect(statuses.slice(0, 10)).not.toContain(429);
      expect(statuses.slice(10)).toEqual([429, 429]);
    });
  });
});

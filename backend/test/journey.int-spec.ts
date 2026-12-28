import request from 'supertest';
import { createTestApp, resetDatabase } from './setup/app';
import { createUser, PASSWORD, signedIn } from './setup/users';

interface Mission {
  id: string;
  current_value: number;
  completado: boolean;
}

/** The path of the demo, through the public API only where one exists. */
describe('register, join a classroom, answer and see progress', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;

  beforeAll(async () => {
    ctx = await createTestApp();
    await resetDatabase(ctx.prisma);
  });
  afterAll(() => ctx.app.close());

  it('takes a new student from sign-up to a completed mission', async () => {
    // Teachers and the game catalog only come from the seed.
    await createUser(ctx, 'teacher@example.test', 'TEACHER');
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

    const teacher = await signedIn(ctx, 'teacher@example.test');
    const paralelo = (
      await teacher
        .post('/api/paralelos')
        .send({ nombre: 'A', grado: 3 })
        .expect(201)
    ).body as { id: string; codigo_acceso: string };
    await teacher
      .post('/api/ai/save-questions')
      .send({
        paralelo_id: paralelo.id,
        questions: [
          {
            texto: '¿Cuánto es 2 + 2?',
            opciones: ['1', '2', '3', '4'],
            respuesta_correcta: '4',
          },
        ],
      })
      .expect(201);
    const mission = (
      await teacher
        .post('/api/missions')
        .send({
          paralelo_id: paralelo.id,
          tipo: 'ANSWER_CORRECT',
          goal_value: 1,
          xp_reward: 50,
          fecha_limite: new Date(Date.now() + 86_400_000).toISOString(),
        })
        .expect(201)
    ).body as Mission;

    await request(ctx.app.getHttpServer())
      .post('/api/auth/register')
      .send({
        email: 'new@example.test',
        password: PASSWORD,
        nombre: 'Alumna Nueva',
      })
      .expect(201);
    const student = await signedIn(ctx, 'new@example.test');
    await student
      .post('/api/paralelos/join')
      .send({ codigo_acceso: paralelo.codigo_acceso })
      .expect(201);

    const bank = (
      await student.get(`/api/games/${game.id}/questions`).expect(200)
    ).body as [{ preguntas_json: { id: string; respuestaCorrecta: number }[] }];
    const [question] = bank[0].preguntas_json;
    expect(question.respuestaCorrecta).toBe(3);

    const session = (
      await student
        .post('/api/game-sessions')
        .send({ game_id: game.id })
        .expect(201)
    ).body as { id: string };
    await student
      .post(`/api/game-sessions/${session.id}/attempt`)
      .send({ question_id: question.id, correcta: true })
      .expect(201);

    const mine = (await student.get('/api/missions/my').expect(200)).body as {
      completed: Mission[];
    };
    expect(mine.completed).toMatchObject([
      { id: mission.id, current_value: 1, completado: true },
    ]);

    const ranking = (
      await teacher.get(`/api/paralelos/${paralelo.id}/ranking`).expect(200)
    ).body as { nombre: string; puntos_xp: number }[];
    expect(ranking).toMatchObject([{ nombre: 'Alumna Nueva' }]);
    expect(ranking[0].puntos_xp).toBeGreaterThanOrEqual(50);
  });
});

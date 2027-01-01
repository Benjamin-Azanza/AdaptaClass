import { AiService } from '../src/ai/ai.service';
import { createTestApp, resetDatabase } from './setup/app';
import { createUser, signedIn } from './setup/users';

const question = (overrides: Record<string, unknown> = {}) => ({
  texto: '¿Cuánto es 2 + 2?',
  opciones: ['1', '2', '3', '4'],
  respuesta_correcta: '4',
  ...overrides,
});

describe('question bank', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let owner: Awaited<ReturnType<typeof createOwner>>;

  // A new email each time: sign-in attempts are limited per account.
  let accounts = 0;

  async function createOwner() {
    const code = `T${++accounts}`;
    const email = `teacher${accounts}@example.test`;
    const user = await createUser(ctx, email, 'TEACHER');
    const paralelo = await ctx.prisma.paralelo.create({
      data: {
        nombre: 'A',
        grado: 3,
        teacher_id: user.id,
        codigo_acceso: code,
      },
    });
    const source = await ctx.prisma.questionSource.create({
      data: { teacher_id: user.id, filename: 'a.txt', source_hash: email },
    });
    await ctx.prisma.question.create({
      data: {
        ...question({ texto: 'Anterior' }),
        teacher_id: user.id,
        source_id: source.id,
      },
    });
    return { user, paralelo, source, client: await signedIn(ctx, email) };
  }

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  beforeEach(async () => {
    await resetDatabase(ctx.prisma);
    owner = await createOwner();
  });
  afterAll(() => ctx.app.close());

  /** What the teacher sees in the bank. */
  const texts = async (teacher = owner) => {
    const res = await teacher.client.get('/api/questions').expect(200);
    return (res.body as { texto: string }[]).map((q) => q.texto).sort();
  };

  /** A student of the owner's classroom answers the owner's question. */
  async function answerAsStudent() {
    const student = await createUser(
      ctx,
      `student${++accounts}@example.test`,
      'STUDENT',
    );
    await ctx.prisma.student.update({
      where: { user_id: student.id },
      data: { paralelo_id: owner.paralelo.id },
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
    const question = await ctx.prisma.question.findFirstOrThrow();
    await ctx.prisma.questionAttempt.create({
      data: {
        correcta: true,
        student: { connect: { id: student.id } },
        question: { connect: { id: question.id } },
        game_session: {
          create: { student_id: student.id, game_id: game.id },
        },
      },
    });
    return { game, question, client: await signedIn(ctx, student.email) };
  }

  const save = (teacher: typeof owner, body: Record<string, unknown>) =>
    teacher.client
      .post('/api/ai/save-questions')
      .send({ questions: [question()], ...body });

  it('replaces the questions of a source', async () => {
    await save(owner, { source_id: owner.source.id }).expect(201);

    expect(await texts()).toEqual(['¿Cuánto es 2 + 2?']);
  });

  it('keeps the answers of students when their questions are replaced', async () => {
    await answerAsStudent();

    await save(owner, { source_id: owner.source.id }).expect(201);

    expect(await ctx.prisma.questionAttempt.count()).toBe(1);
    expect(await texts()).toEqual(['¿Cuánto es 2 + 2?']);
  });

  it('keeps the answers of students when a question is deleted', async () => {
    const { question } = await answerAsStudent();

    await owner.client.delete(`/api/questions/${question.id}`).expect(200);

    expect(await ctx.prisma.questionAttempt.count()).toBe(1);
    expect(await texts()).toEqual([]);
  });

  it('stops offering a deleted question everywhere', async () => {
    const student = await answerAsStudent();
    const path = `/api/questions/${student.question.id}`;

    await owner.client.delete(path).expect(200);

    const temas = await owner.client.get('/api/temas').expect(200);
    expect(temas.body).toEqual([]);
    const sources = await owner.client.get('/api/question-sources').expect(200);
    expect(sources.body).toMatchObject([{ _count: { questions: 0 } }]);
    const played = await student.client
      .get(`/api/games/${student.game.id}/questions`)
      .expect(200);
    expect(played.body).toEqual([{ preguntas_json: [] }]);
    const catalog = await student.client.get('/api/games').expect(200);
    expect(catalog.body).toMatchObject([{ questionsCount: 0 }]);
    await owner.client
      .post('/api/adapta-g/create')
      .send({ questionCount: 5 })
      .expect(400);
    await owner.client.patch(path).send({ texto: 'Otra' }).expect(404);
    await owner.client.delete(path).expect(404);
  });

  it('does not let a teacher replace the questions of another', async () => {
    const other = await createOwner();

    await save(other, { source_id: owner.source.id }).expect(404);

    const kept = await ctx.prisma.question.findMany({
      where: { source_id: owner.source.id },
    });
    expect(kept.map((q) => [q.texto, q.teacher_id])).toEqual([
      ['Anterior', owner.user.id],
    ]);
  });

  it('does not let a teacher save into the classroom of another', async () => {
    const other = await createOwner();

    await save(other, { paralelo_id: owner.paralelo.id }).expect(404);

    expect(
      await ctx.prisma.question.count({
        where: { paralelo_id: owner.paralelo.id },
      }),
    ).toBe(0);
  });

  it('keeps the previous questions when an insert fails halfway', async () => {
    await ctx.prisma.$executeRawUnsafe(
      `CREATE OR REPLACE FUNCTION fail_on_boom() RETURNS trigger AS
       $$ BEGIN IF NEW.texto = 'boom' THEN RAISE EXCEPTION 'boom'; END IF;
       RETURN NEW; END $$ LANGUAGE plpgsql`,
    );
    await ctx.prisma.$executeRawUnsafe(
      `CREATE TRIGGER fail_on_boom BEFORE INSERT ON questions
       FOR EACH ROW EXECUTE FUNCTION fail_on_boom()`,
    );
    try {
      await save(owner, {
        source_id: owner.source.id,
        questions: [question(), question({ texto: 'boom' })],
      }).expect(500);

      expect(await texts()).toEqual(['Anterior']);
    } finally {
      await ctx.prisma.$executeRawUnsafe(
        'DROP TRIGGER fail_on_boom ON questions',
      );
    }
  });

  it.each([
    ['no questions', []],
    ['more than 30 questions', Array.from({ length: 31 }, () => question())],
    ['an empty text', [question({ texto: '   ' })]],
    ['a long text', [question({ texto: 'a'.repeat(501) })]],
    ['three options', [question({ opciones: ['1', '2', '4'] })]],
    ['five options', [question({ opciones: ['1', '2', '3', '4', '5'] })]],
    ['repeated options', [question({ opciones: ['4', '4 ', '3', '2'] })]],
    ['an empty option', [question({ opciones: ['', '2', '3', '4'] })]],
    [
      'a long option',
      [question({ opciones: ['a'.repeat(201), '2', '3', '4'] })],
    ],
    ['an answer outside the options', [question({ respuesta_correcta: '5' })]],
  ])('rejects %s', async (_case, questions) => {
    await save(owner, { source_id: owner.source.id, questions }).expect(400);

    expect(await texts()).toEqual(['Anterior']);
  });

  it.each([
    ['an answer outside the options', { respuesta_correcta: '9' }],
    ['options without the current answer', { opciones: ['a', 'b', 'c', 'd'] }],
    ['repeated options', { opciones: ['4', '4', '3', '2'] }],
  ])('rejects an edit that leaves %s', async (_case, change) => {
    const current = await ctx.prisma.question.findFirstOrThrow();

    await owner.client
      .patch(`/api/questions/${current.id}`)
      .send(change)
      .expect(400);

    expect(await ctx.prisma.question.findFirstOrThrow()).toEqual(current);
  });

  it('accepts a valid edit', async () => {
    const current = await ctx.prisma.question.findFirstOrThrow();

    await owner.client
      .patch(`/api/questions/${current.id}`)
      .send({ respuesta_correcta: '3' })
      .expect(200);
  });

  describe('generation', () => {
    const text = 'La fotosíntesis permite a las plantas fabricar alimento. ';
    const generate = (teacher: typeof owner, paraleloId: string) =>
      teacher.client
        .post('/api/ai/generate-questions')
        .field('amount', '2')
        .field('difficulty', 'Basico')
        .field('paralelo_id', paraleloId)
        .attach('file', Buffer.from(text.repeat(20)), {
          filename: 'plantas.txt',
          contentType: 'text/plain',
        });

    // The AI provider is the only thing simulated.
    const answerWith = (preguntas: unknown[]) =>
      jest
        .spyOn(
          ctx.app.get<{ callLlmWithJsonModeFallback: () => Promise<unknown> }>(
            AiService,
          ),
          'callLlmWithJsonModeFallback',
        )
        .mockResolvedValue({
          choices: [
            {
              finish_reason: 'stop',
              message: { content: JSON.stringify({ preguntas }) },
            },
          ],
        });

    afterEach(() => jest.restoreAllMocks());

    it('drops generated questions that break the shared rules', async () => {
      const good = { texto: 'A', opciones: ['1', '2', '3', '4'] };
      answerWith([
        { ...good, respuestaCorrecta: 0 },
        { ...good, opciones: ['1', '1', '3', '4'], respuestaCorrecta: 0 },
      ]);

      const res = await generate(owner, owner.paralelo.id).expect(201);

      expect((res.body as { questions: unknown[] }).questions).toHaveLength(1);
    });

    it('does not bring deleted questions back from the cache', async () => {
      const llm = answerWith([
        { texto: 'A', opciones: ['1', '2', '3', '4'], respuestaCorrecta: 0 },
      ]);
      const first = await generate(owner, owner.paralelo.id).expect(201);
      const { source_id } = first.body as { source_id: string };
      await save(owner, { source_id }).expect(201);
      const saved = await ctx.prisma.question.findFirstOrThrow({
        where: { source_id },
      });
      await owner.client.delete(`/api/questions/${saved.id}`).expect(200);

      const again = await generate(owner, owner.paralelo.id).expect(201);

      expect(again.body).toMatchObject({ cached: false });
      expect(llm).toHaveBeenCalledTimes(2);
    });

    it.each([
      ['a document without text', 'escaneado.txt', 'text/plain', ' \n 1 \n'],
      ['an old .doc', 'viejo.doc', 'application/msword', 'x'],
    ])('rejects %s before asking the AI', async (_, filename, type, body) => {
      const llm = answerWith([]);

      await owner.client
        .post('/api/ai/generate-questions')
        .field('amount', '2')
        .field('difficulty', 'Basico')
        .attach('file', Buffer.from(body), { filename, contentType: type })
        .expect(400);

      expect(llm).not.toHaveBeenCalled();
    });

    it('does not generate for the classroom of another teacher', async () => {
      const other = await createOwner();
      const llm = answerWith([]);

      await generate(other, owner.paralelo.id).expect(404);

      expect(llm).not.toHaveBeenCalled();
    });
  });
});

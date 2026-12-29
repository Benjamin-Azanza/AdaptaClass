import { schoolDay } from '../common/school-day';
import { PrismaService } from '../prisma/prisma.service';

/**
 * A session counts as played once something happened in it. Opening a game is
 * enough to create one.
 */
export const PLAYED_SESSION = {
  OR: [{ minutos_jugados: { gt: 0 } }, { preguntas_intentadas: { gt: 0 } }],
};

/** Stores an answer and the session counters together. */
export async function recordAttempt(
  prisma: PrismaService,
  data: {
    student_id: string;
    question_id: string;
    game_session_id: string;
    correcta: boolean;
  },
) {
  const [attempt] = await prisma.$transaction([
    prisma.questionAttempt.create({ data }),
    prisma.gameSession.update({
      where: { id: data.game_session_id },
      data: {
        preguntas_intentadas: { increment: 1 },
        ...(data.correcta && { preguntas_correctas: { increment: 1 } }),
      },
    }),
  ]);
  return attempt;
}

/** Right answers for rewards: each question counts once per day. */
export async function countCorrectAnswers(
  prisma: PrismaService,
  studentId: string,
  since?: Date,
): Promise<number> {
  const rows = await prisma.questionAttempt.findMany({
    where: {
      student_id: studentId,
      correcta: true,
      ...(since && { answered_at: { gte: since } }),
    },
    select: { question_id: true, answered_at: true },
  });
  return new Set(
    rows.map((r) => `${r.question_id} ${schoolDay(r.answered_at)}`),
  ).size;
}

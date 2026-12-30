import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MissionsService } from '../missions/missions.service';
import { CreateSessionDto } from './dto/create-session.dto';
import { HeartbeatDto } from './dto/heartbeat.dto';
import { AttemptDto } from './dto/attempt.dto';
import { recordAttempt } from './attempts';
import { classroomQuestions } from '../questions/question-rules';

// Games report every 30 s. A minute absorbs a late beat, or a background tab
// that the browser slows down, without paying for time nobody was there.
const MAX_MINUTES_PER_BEAT = 1;
/** Largest value of the column, Decimal(5,2). */
const MAX_SESSION_MINUTES = 999.99;

@Injectable()
export class GameSessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly missionsService: MissionsService,
  ) {}

  async createSession(dto: CreateSessionDto, studentId: string) {
    const game = await this.prisma.game.count({ where: { id: dto.game_id } });
    if (!game) throw new NotFoundException('Juego no encontrado');

    return this.prisma.gameSession.create({
      data: {
        student_id: studentId,
        game_id: dto.game_id,
        minutos_jugados: 0,
        preguntas_correctas: 0,
        preguntas_intentadas: 0,
      },
    });
  }

  async processHeartbeat(
    sessionId: string,
    dto: HeartbeatDto,
    studentId: string,
  ) {
    const session = await this.prisma.gameSession.findUnique({
      where: { id: sessionId },
    });

    if (!session || session.student_id !== studentId) {
      throw new NotFoundException('Sesión no encontrada o no autorizada');
    }

    // Credit only time that has passed on the server and was not counted yet,
    // whichever session it is reported on.
    const updated = await this.prisma.$transaction(async (tx) => {
      // The no-op write locks the student row: beats are counted one by one.
      const student = await tx.student.update({
        where: { user_id: studentId },
        data: { puntos_xp: { increment: 0 } },
      });
      const now = new Date();
      const from = Math.max(
        session.started_at.getTime(),
        student.tiempo_contado_hasta?.getTime() ?? 0,
      );
      // Read again under the lock: another beat may have added to it.
      const current = await tx.gameSession.findUniqueOrThrow({
        where: { id: sessionId },
        select: { minutos_jugados: true },
      });
      const minutes = Math.max(
        0,
        Math.min(
          dto.played_minutes,
          MAX_MINUTES_PER_BEAT,
          (now.getTime() - from) / 60_000,
          MAX_SESSION_MINUTES - Number(current.minutos_jugados),
        ),
      );
      await tx.student.update({
        where: { user_id: studentId },
        data: { tiempo_contado_hasta: now },
      });
      return tx.gameSession.update({
        where: { id: sessionId },
        data: {
          // Rounded here so that float noise cannot overflow the column.
          minutos_jugados: Number(
            (Number(current.minutos_jugados) + minutes).toFixed(2),
          ),
        },
      });
    });

    await this.missionsService.recalculateMissionsFor(studentId);

    return updated;
  }

  async registerAttempt(sessionId: string, dto: AttemptDto, studentId: string) {
    const session = await this.prisma.gameSession.findUnique({
      where: { id: sessionId },
    });

    if (!session || session.student_id !== studentId) {
      throw new NotFoundException('Sesión no encontrada o no autorizada');
    }

    const question = await this.findAnswerable(dto.question_id, studentId);
    const attempt = await recordAttempt(this.prisma, {
      student_id: studentId,
      question_id: dto.question_id,
      game_session_id: sessionId,
      correcta: dto.answer === question.respuesta_correcta,
    });

    await this.missionsService.recalculateMissionsFor(studentId);

    return attempt;
  }

  // Archived questions count: a game may still be showing one just replaced.
  private async findAnswerable(questionId: string, studentId: string) {
    const student = await this.prisma.student.findUnique({
      where: { user_id: studentId },
      select: { paralelo: { select: { id: true, teacher_id: true } } },
    });
    const paralelo = student?.paralelo;
    const question =
      paralelo &&
      (await this.prisma.question.findFirst({
        where: {
          id: questionId,
          ...classroomQuestions(paralelo.teacher_id, paralelo.id),
        },
      }));
    if (!question) throw new NotFoundException('Pregunta no encontrada');
    return question;
  }

  async findOne(sessionId: string, studentId: string) {
    const session = await this.prisma.gameSession.findUnique({
      where: { id: sessionId },
      include: {
        game: true,
      },
    });

    if (!session || session.student_id !== studentId) {
      throw new NotFoundException('Sesión no encontrada o no autorizada');
    }

    return session;
  }
}

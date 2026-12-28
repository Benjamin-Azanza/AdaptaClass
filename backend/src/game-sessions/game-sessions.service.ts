import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MissionsService } from '../missions/missions.service';
import { CreateSessionDto } from './dto/create-session.dto';
import { HeartbeatDto } from './dto/heartbeat.dto';
import { AttemptDto } from './dto/attempt.dto';
import { recordAttempt } from './attempts';
import { classroomQuestions } from '../questions/question-rules';

@Injectable()
export class GameSessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly missionsService: MissionsService,
  ) {}

  async createSession(dto: CreateSessionDto, studentId: string) {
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
      const minutes = Math.max(
        0,
        Math.min(dto.played_minutes, (now.getTime() - from) / 60_000),
      );
      await tx.student.update({
        where: { user_id: studentId },
        data: { tiempo_contado_hasta: now },
      });
      return tx.gameSession.update({
        where: { id: sessionId },
        data: { minutos_jugados: { increment: minutes } },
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

import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';

import { QuestionDto } from './dto/question.dto';
import { UpdateQuestionDto } from './dto/update-question.dto';
import { ACTIVE_QUESTION } from './question-rules';

@Injectable()
export class QuestionsService {
  constructor(private readonly prisma: PrismaService) {}

  async listSources(teacherId: string) {
    return this.prisma.questionSource.findMany({
      where: { teacher_id: teacherId },
      include: {
        _count: {
          select: { questions: { where: ACTIVE_QUESTION } },
        },
      },
      orderBy: { created_at: 'desc' },
    });
  }

  async listTemas(teacherId: string) {
    const records = await this.prisma.question.findMany({
      where: { teacher_id: teacherId, ...ACTIVE_QUESTION },
      select: { tema: true },
      distinct: ['tema'],
    });
    return records.map((r) => r.tema).sort();
  }

  async listQuestions(teacherId: string, tema?: string) {
    return this.prisma.question.findMany({
      where: {
        teacher_id: teacherId,
        ...ACTIVE_QUESTION,
        ...(tema ? { tema } : {}),
      },
      orderBy: { created_at: 'desc' },
    });
  }

  /** Replaces the questions of a source, or adds to the bank without one. */
  async saveQuestions(
    tema: string,
    sourceId: string | null,
    questions: QuestionDto[],
    userId: string,
    paraleloId?: string,
  ) {
    await this.assertOwnParalelo(paraleloId, userId);
    const source = sourceId
      ? await this.prisma.questionSource.findFirst({
          where: { id: sourceId, teacher_id: userId },
        })
      : null;
    if (sourceId && !source) {
      throw new NotFoundException('Material no encontrado');
    }

    const create = this.prisma.question.createManyAndReturn({
      data: questions.map((q) => ({
        teacher_id: userId,
        paralelo_id: paraleloId || null,
        source_id: source?.id ?? null,
        tema,
        texto: q.texto,
        opciones: q.opciones,
        respuesta_correcta: q.respuesta_correcta,
      })),
    });
    if (!source) {
      const saved = await create;
      return { count: saved.length, questions: saved };
    }

    // One transaction: a failed insert must not lose the previous questions.
    // They are archived, not deleted: students may have answered them.
    const [, saved] = await this.prisma.$transaction([
      this.prisma.question.updateMany({
        where: {
          source_id: source.id,
          teacher_id: userId,
          ...ACTIVE_QUESTION,
        },
        data: { archivada: true },
      }),
      create,
    ]);
    return {
      count: saved.length,
      questions: saved,
      replacedSourceHash: source.source_hash,
    };
  }

  async assertOwnParalelo(
    paraleloId: string | undefined,
    teacherId: string,
  ): Promise<void> {
    if (!paraleloId) return;
    const owned = await this.prisma.paralelo.count({
      where: { id: paraleloId, teacher_id: teacherId },
    });
    if (!owned) throw new NotFoundException('Paralelo no encontrado');
  }

  async updateQuestion(
    questionId: string,
    teacherId: string,
    dto: UpdateQuestionDto,
  ) {
    const question = await this.findOwnActive(questionId, teacherId);
    // The rules apply to the question as it will be after the edit.
    const merged = plainToInstance(QuestionDto, {
      texto: dto.texto ?? question.texto,
      opciones: dto.opciones ?? question.opciones,
      respuesta_correcta: dto.respuesta_correcta ?? question.respuesta_correcta,
    });
    const errors = await validate(merged);
    if (errors.length) {
      throw new BadRequestException(
        errors.flatMap((e) => Object.values(e.constraints ?? {})),
      );
    }
    return this.prisma.question.update({
      where: { id: questionId },
      data: {
        texto: merged.texto,
        opciones: merged.opciones,
        respuesta_correcta: merged.respuesta_correcta,
      },
    });
  }

  async deleteQuestion(questionId: string, teacherId: string) {
    await this.findOwnActive(questionId, teacherId);
    // Deleting the row would take the answers of students with it.
    await this.prisma.question.update({
      where: { id: questionId },
      data: { archivada: true },
    });
    return { ok: true };
  }

  private async findOwnActive(questionId: string, teacherId: string) {
    const question = await this.prisma.question.findFirst({
      where: { id: questionId, teacher_id: teacherId, ...ACTIVE_QUESTION },
    });
    if (!question) {
      throw new NotFoundException('Pregunta no encontrada o no autorizada');
    }
    return question;
  }
}

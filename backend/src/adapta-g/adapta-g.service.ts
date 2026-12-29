import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomInt, randomUUID } from 'crypto';
import {
  AdaptaGRedisService,
  AdaptaGRoomState,
} from './adapta-g-redis.service';
import { CreateRoomDto, MiniGameTickDto } from './dto/adapta-g.dto';
import { recordAttempt } from '../game-sessions/attempts';
import { ROOM_CHANNEL_PREFIX, roomChannel } from './room-channel';
import { PusherService } from '../pusher/pusher.service';
import { PrismaService } from '../prisma/prisma.service';
import { ACTIVE_QUESTION } from '../questions/question-rules';

/** Each minigame question answered right is worth this much. */
const MINIGAME_POINTS = 100;

@Injectable()
export class AdaptaGService {
  private readonly logger = new Logger(AdaptaGService.name);

  constructor(
    private readonly redisService: AdaptaGRedisService,
    private readonly pusherService: PusherService,
    private readonly prisma: PrismaService,
  ) {}

  private readonly roomQueues = new Map<string, Promise<unknown>>();

  /**
   * Runs one change of a room at a time, so none overwrites another. Events
   * are sent afterwards, to keep the queue short.
   */
  // shortcut: the queue is per process; several instances need a Redis lock.
  private async inRoom<T>(
    pin: string,
    change: (emit: (event: string, data: unknown) => void) => Promise<T>,
  ): Promise<T> {
    const events: [string, unknown][] = [];
    const result = (this.roomQueues.get(pin) ?? Promise.resolve()).then(() =>
      change((event, data) => events.push([event, data])),
    );
    const settled = result.catch(() => undefined);
    this.roomQueues.set(pin, settled);
    void settled.then(() => {
      if (this.roomQueues.get(pin) === settled) this.roomQueues.delete(pin);
    });
    const value = await result;
    for (const [event, data] of events) {
      await this.pusherService.triggerEvent(roomChannel(pin), event, data);
    }
    return value;
  }

  private generatePin(): string {
    return randomInt(100_000, 1_000_000).toString(); // 6 digits
  }

  private async findRoom(pin: string): Promise<AdaptaGRoomState> {
    const room = await this.redisService.getRoom(pin);
    if (!room) throw new NotFoundException('Sala no encontrada');
    return room;
  }

  // Someone without access gets the same 404 as for a room that doesn't
  // exist: knowing the PIN is not enough.
  private async findRoomAs(
    pin: string,
    userId: string,
    who: 'teacher' | 'player' | 'member',
  ): Promise<AdaptaGRoomState> {
    const room = await this.findRoom(pin);
    const isTeacher = room.teacherId === userId;
    const isPlayer = Object.hasOwn(room.players, userId);
    const allowed = {
      teacher: isTeacher,
      player: isPlayer,
      member: isTeacher || isPlayer,
    }[who];
    if (!allowed) throw new NotFoundException('Sala no encontrada');
    return room;
  }

  /**
   * Stores an answer before the room changes and returns whether it was right.
   * If saving the room then fails, the retry finds the answer here and keeps it.
   */
  private async saveAnswer(data: Parameters<typeof recordAttempt>[1]) {
    try {
      const stored = await this.prisma.questionAttempt.findFirst({
        where: {
          game_session_id: data.game_session_id,
          question_id: data.question_id,
        },
        orderBy: { answered_at: 'asc' },
      });
      if (stored) return stored.correcta;
      await recordAttempt(this.prisma, data);
      return data.correcta;
    } catch (err) {
      this.logger.error(`Failed to save QuestionAttempt: ${String(err)}`);
      throw new ServiceUnavailableException(
        'No se pudo guardar tu respuesta. Inténtalo de nuevo.',
      );
    }
  }

  async authorizeChannel(socketId: string, channel: string, userId: string) {
    const pin = channel.slice(ROOM_CHANNEL_PREFIX.length);
    await this.findRoomAs(pin, userId, 'member');
    return this.pusherService.authorizeChannel(socketId, channel);
  }

  async createRoom(
    teacherId: string,
    {
      // Number of questions for the kahoot rounds.
      questionCount,
      mode = 'NORMAL',
      miniGameRoute,
      miniGameDuration,
      // Exact-match paralelo scope: a specific id pulls only that classroom's
      // questions; falsy (the "General" option) pulls only the unassigned
      // ones. Mirrors the Bank page filter so the count the teacher saw
      // matches the pool.
      paraleloId,
      // How many questions to inject into the Phaser minigame. The game and
      // the kahoot draw disjoint slices from the same shuffled pool.
      gameQuestionCount = 0,
    }: CreateRoomDto,
  ) {
    const allQuestions = await this.prisma.question.findMany({
      where: {
        teacher_id: teacherId,
        paralelo_id: paraleloId || null,
        ...ACTIVE_QUESTION,
      },
    });

    if (allQuestions.length === 0) {
      throw new BadRequestException(
        'No hay preguntas disponibles para el paralelo seleccionado.',
      );
    }

    const normalize = (q: (typeof allQuestions)[number]) => {
      const opciones = Array.isArray(q.opciones)
        ? (q.opciones as string[])
        : [];
      const correctIndex = opciones.indexOf(q.respuesta_correcta);
      return {
        id: q.id,
        texto: q.texto,
        opciones,
        respuestaCorrecta: correctIndex !== -1 ? correctIndex : 0,
      };
    };

    const shuffled = [...allQuestions].sort(() => 0.5 - Math.random());

    // Clamp both counts to what's actually available, drawing the minigame
    // slice first and the kahoot slice from the remainder so they never overlap.
    const safeGameCount = Math.max(
      0,
      Math.min(gameQuestionCount, shuffled.length),
    );
    const safeKahootCount = Math.max(
      0,
      Math.min(questionCount, shuffled.length - safeGameCount),
    );

    const gameQuestions = shuffled
      .slice(0, safeGameCount)
      .map(normalize)
      .map((q, i) => ({ ...q, index: i }));
    const kahootQuestions = shuffled
      .slice(safeGameCount, safeGameCount + safeKahootCount)
      .map(normalize)
      .map((q, i) => ({ ...q, index: i }));

    const pin = this.generatePin();
    const roomState: AdaptaGRoomState = {
      pin,
      teacherId,
      paraleloId,
      mode,
      state: 'LOBBY',
      miniGameRoute,
      miniGameDuration,
      questions: kahootQuestions,
      gameQuestions,
      currentQuestionIndex: -1,
      questionStartedAt: null,
      answeredBy: [],
      players: {},
    };

    await this.redisService.saveRoom(pin, roomState);
    return {
      pin,
      questions: kahootQuestions.length,
      gameQuestions: gameQuestions.length,
    };
  }

  async getRoomState(pin: string, userId: string) {
    const room = await this.findRoomAs(pin, userId, 'member');

    const safeQuestions = room.questions.map((q) => ({
      index: q.index,
      texto: q.texto,
      opciones: q.opciones,
    }));

    // Minigame questions carry the correct answer because the Phaser scene
    // scores locally (same contract as GET /games/:id/questions). They're a
    // disjoint set from the kahoot questions, so this doesn't leak answers.
    const gameQuestions = (room.gameQuestions ?? []).map((q) => ({
      id: q.id,
      index: q.index,
      texto: q.texto,
      opciones: q.opciones,
      respuestaCorrecta: q.respuestaCorrecta,
    }));

    return {
      pin: room.pin,
      state: room.state,
      mode: room.mode,
      miniGameRoute: room.miniGameRoute,
      miniGameDuration: room.miniGameDuration,
      miniGameStartedAt: room.miniGameStartedAt,
      currentQuestionIndex: room.currentQuestionIndex,
      players: room.players,
      answeredBy: room.answeredBy,
      totalQuestions: room.questions.length,
      gameQuestions, // empty unless the teacher enabled questions in the minigame
      currentQuestion:
        room.state === 'PLAYING'
          ? safeQuestions[room.currentQuestionIndex]
          : null,
      safeQuestions: room.mode === 'DINERO' ? safeQuestions : undefined, // Dinero mode needs all questions client-side
    };
  }

  async joinRoom(pin: string, studentId: string) {
    return this.inRoom(pin, async (emit) => {
      const room = await this.findRoom(pin);
      // Only students of the teacher (of that classroom, if the room has one).
      const student = await this.prisma.student.findFirst({
        where: {
          user_id: studentId,
          paralelo: { teacher_id: room.teacherId, id: room.paraleloId },
        },
        select: { nombre: true },
      });
      if (!student) throw new NotFoundException('Sala no encontrada');
      if (room.state !== 'LOBBY')
        throw new BadRequestException('La partida ya ha comenzado');

      if (!room.players[studentId]) {
        const sessionId = randomUUID();
        try {
          let game = null;
          if (room.miniGameRoute) {
            // This relies on finding the game by its default config. It's a bit
            // hacky, but safe since config is known.
            const games = await this.prisma.game.findMany();
            game = games.find(
              (g) =>
                (g.config_default as { rutaJuego?: string } | null)
                  ?.rutaJuego === room.miniGameRoute,
            );
          }
          game ??= await this.prisma.game.findFirstOrThrow(); // Fallback

          await this.prisma.gameSession.create({
            data: {
              id: sessionId,
              student_id: studentId,
              game_id: game.id,
              minutos_jugados: 0,
              preguntas_correctas: 0,
              preguntas_intentadas: 0,
            },
          });
        } catch (err) {
          this.logger.error(
            `Failed to create GameSession for student ${studentId}`,
            err,
          );
          throw new ServiceUnavailableException(
            'No se pudo entrar a la sala. Inténtalo de nuevo.',
          );
        }

        room.players[studentId] = {
          name: student.nombre,
          score: 0,
          money: 0,
          streak: 0,
          currentQuestionIndex: 0,
          gameSessionId: sessionId,
        };
        await this.redisService.saveRoom(pin, room);

        emit('player-joined', {
          id: studentId,
          name: student.nombre,
          totalPlayers: Object.keys(room.players).length,
        });
      }

      return { success: true };
    });
  }

  async startMiniGame(pin: string, teacherId: string) {
    return this.inRoom(pin, async (emit) => {
      const room = await this.findRoomAs(pin, teacherId, 'teacher');
      if (!room.miniGameRoute)
        throw new BadRequestException('No hay minijuego configurado');

      room.state = 'MINIGAME';
      room.miniGameStartedAt = Date.now();
      await this.redisService.saveRoom(pin, room);

      emit('minigame-started', {
        startedAt: room.miniGameStartedAt,
        duration: room.miniGameDuration,
      });

      return { state: 'MINIGAME' };
    });
  }

  async miniGameTick(
    pin: string,
    studentId: string,
    { question_id, answer }: MiniGameTickDto,
  ) {
    return this.inRoom(pin, async (emit) => {
      const room = await this.findRoomAs(pin, studentId, 'player');
      const player = room.players[studentId];
      const question = room.gameQuestions?.find((q) => q.id === question_id);
      player.answeredInGame ??= [];
      if (
        room.state !== 'MINIGAME' ||
        !question ||
        question.opciones[question.respuestaCorrecta] !== answer ||
        player.answeredInGame.includes(question_id)
      ) {
        return { success: false };
      }

      player.answeredInGame.push(question_id);
      if (room.mode === 'DINERO') {
        player.money += MINIGAME_POINTS;
      } else {
        player.score += MINIGAME_POINTS;
      }
      await this.redisService.saveRoom(pin, room);

      // Notify teacher ranking update silently
      emit('player-score-update', {
        id: studentId,
        score: player.score,
        money: player.money,
      });
      return { success: true };
    });
  }

  async startNextQuestion(pin: string, teacherId: string) {
    return this.inRoom(pin, async (emit) => {
      const room = await this.findRoomAs(pin, teacherId, 'teacher');

      if (room.mode === 'DINERO') {
        // Asynchronous mode: start once, broadcast "go", and students handle their own state
        room.state = 'PLAYING';
        room.questionStartedAt = Date.now();
        await this.redisService.saveRoom(pin, room);

        const safeQuestions = room.questions.map((q) => ({
          index: q.index,
          texto: q.texto,
          opciones: q.opciones,
        }));

        emit('game-started-async', {
          questions: safeQuestions,
        });
        return { state: 'PLAYING' };
      }

      // Synchronous NORMAL mode
      room.currentQuestionIndex++;
      if (room.currentQuestionIndex >= room.questions.length) {
        room.state = 'FINISHED';
        await this.redisService.saveRoom(pin, room);

        const ranking = Object.values(room.players).sort(
          (a, b) => b.score - a.score,
        );
        emit('game-finished', {
          ranking,
        });
        return { state: 'FINISHED', ranking };
      }

      room.state = 'PLAYING';
      room.questionStartedAt = Date.now();
      room.answeredBy = [];
      await this.redisService.saveRoom(pin, room);

      const question = room.questions[room.currentQuestionIndex];

      emit('new-question', {
        index: room.currentQuestionIndex,
        texto: question.texto,
        opciones: question.opciones,
        timeLimit: 20,
      });

      return { state: 'PLAYING', questionIndex: room.currentQuestionIndex };
    });
  }

  async answerQuestion(pin: string, studentId: string, answerIndex: number) {
    return this.inRoom(pin, async (emit) => {
      const room = await this.findRoomAs(pin, studentId, 'player');
      if (room.state !== 'PLAYING')
        throw new BadRequestException('No hay una pregunta activa');

      if (room.mode === 'DINERO') {
        const player = room.players[studentId];
        if (player.currentQuestionIndex >= room.questions.length)
          throw new BadRequestException('Ya terminaste');

        const question = room.questions[player.currentQuestionIndex];
        const correct = await this.saveAnswer({
          student_id: studentId,
          question_id: question.id,
          game_session_id: player.gameSessionId,
          correcta: answerIndex === question.respuestaCorrecta,
        });

        let moneyEarned = 0;
        if (correct) {
          // Progression: 1, 5, 15, 30, 50, 100...
          const rewards = [1, 5, 15, 30, 50, 75, 100, 150, 200, 300];
          moneyEarned = rewards[Math.min(player.streak, rewards.length - 1)];
          player.money += moneyEarned;
          player.streak++;
        } else {
          player.streak = 0; // Reset streak
        }

        player.currentQuestionIndex++;
        const finished = player.currentQuestionIndex >= room.questions.length;
        // The first player to finish ends the game for everyone.
        if (finished) room.state = 'FINISHED';
        await this.redisService.saveRoom(pin, room);

        // Notify teacher ranking update
        emit('player-score-update', {
          id: studentId,
          money: player.money,
          finished,
        });
        if (finished) {
          const ranking = Object.values(room.players).sort(
            (a, b) => b.money - a.money,
          );
          emit('game-finished', {
            ranking,
          });
        }

        return {
          correct,
          pointsEarned: moneyEarned,
          totalScore: player.money,
          nextIndex: player.currentQuestionIndex,
          finished: player.currentQuestionIndex >= room.questions.length,
        };
      }

      // NORMAL MODE
      if (room.answeredBy.includes(studentId))
        throw new BadRequestException('Ya respondiste esta pregunta');

      const question = room.questions[room.currentQuestionIndex];
      let pointsEarned = 0;
      const correct = await this.saveAnswer({
        student_id: studentId,
        question_id: question.id,
        game_session_id: room.players[studentId].gameSessionId,
        correcta: answerIndex === question.respuestaCorrecta,
      });

      if (correct) {
        const timeElapsed = Date.now() - (room.questionStartedAt || Date.now());
        const maxTime = 20000;
        if (timeElapsed < maxTime) {
          pointsEarned = 500 + Math.round((1 - timeElapsed / maxTime) * 500);
        } else {
          pointsEarned = 500;
        }
      }

      room.players[studentId].score += pointsEarned;
      room.answeredBy.push(studentId);
      await this.redisService.saveRoom(pin, room);

      emit('player-answered', {
        totalAnswered: room.answeredBy.length,
      });

      return {
        correct,
        pointsEarned,
        totalScore: room.players[studentId].score,
      };
    });
  }
}

import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  MAX_OPCION_LEN,
  OPTIONS_PER_QUESTION,
} from '../../questions/question-rules';

const MAX_ROOM_QUESTIONS = 200;

export class CreateRoomDto {
  @IsInt()
  @Min(0)
  @Max(MAX_ROOM_QUESTIONS)
  questionCount: number;

  @IsOptional()
  @IsIn(['NORMAL', 'DINERO'])
  mode?: 'NORMAL' | 'DINERO';

  @IsOptional()
  @IsString()
  @MaxLength(200)
  miniGameRoute?: string;

  @IsOptional()
  @IsInt()
  @Min(10)
  @Max(60)
  miniGameDuration?: number;

  @IsOptional()
  @IsUUID()
  paraleloId?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_ROOM_QUESTIONS)
  gameQuestionCount?: number;
}

export class MiniGameTickDto {
  @IsUUID()
  question_id: string;

  @IsString()
  @MaxLength(MAX_OPCION_LEN)
  answer: string;
}

export class AnswerDto {
  @IsInt()
  @Min(0)
  @Max(OPTIONS_PER_QUESTION - 1)
  answerIndex: number;
}

export class ChannelAuthDto {
  @Matches(/^\d+\.\d+$/)
  socket_id: string;

  @Matches(/^private-room-\d{6}$/)
  channel_name: string;
}

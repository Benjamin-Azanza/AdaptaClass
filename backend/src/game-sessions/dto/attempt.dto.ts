import { IsString, IsUUID, MaxLength } from 'class-validator';
import { MAX_OPCION_LEN } from '../../questions/question-rules';

export class AttemptDto {
  @IsUUID()
  question_id: string;

  /** Text of the chosen option; games shuffle them. The server grades it. */
  @IsString()
  @MaxLength(MAX_OPCION_LEN)
  answer: string;
}

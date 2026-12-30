import { IsOptional } from 'class-validator';

/**
 * A partial edit. Only the field names are checked here; the service validates
 * the resulting question with QuestionDto.
 */
export class UpdateQuestionDto {
  @IsOptional()
  texto?: string;

  @IsOptional()
  opciones?: string[];

  @IsOptional()
  respuesta_correcta?: string;
}

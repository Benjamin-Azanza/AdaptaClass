import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ListQuestionsQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  tema?: string;
}

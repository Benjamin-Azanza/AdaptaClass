import { IsOptional, IsUUID } from 'class-validator';

export class TeacherMetricsQueryDto {
  @IsOptional()
  @IsUUID()
  paraleloId?: string;
}

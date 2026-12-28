import { IsOptional, IsUUID } from 'class-validator';

export class ListMissionsQueryDto {
  @IsOptional()
  @IsUUID()
  paralelo_id?: string;
}

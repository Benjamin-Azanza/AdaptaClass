import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { MissionsService } from './missions.service';
import { ListMissionsQueryDto } from './dto/list-missions.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';
import { CreateMissionDto } from './dto/create-mission.dto';
import type { AuthenticatedRequest } from '../common/types/authenticated-request';

@Controller('missions')
@UseGuards(JwtAuthGuard, RolesGuard)
export class MissionsController {
  constructor(private readonly missionsService: MissionsService) {}

  @Post()
  @Roles(Role.TEACHER)
  async create(
    @Body() dto: CreateMissionDto,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.missionsService.create(dto, req.user.sub);
  }

  @Get('my')
  @Roles(Role.STUDENT)
  async getMyMissions(@Request() req: AuthenticatedRequest) {
    return this.missionsService.getMyMissions(req.user.sub);
  }

  @Get()
  @Roles(Role.TEACHER)
  async listForTeacher(
    @Query() query: ListMissionsQueryDto,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.missionsService.listForTeacher(req.user.sub, query.paralelo_id);
  }

  @Get(':id/progress')
  @Roles(Role.TEACHER)
  async getProgressDetail(
    @Param('id') id: string,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.missionsService.getProgressDetail(id, req.user.sub);
  }

  @Delete(':id')
  @Roles(Role.TEACHER)
  async remove(@Param('id') id: string, @Request() req: AuthenticatedRequest) {
    return this.missionsService.remove(id, req.user.sub);
  }
}

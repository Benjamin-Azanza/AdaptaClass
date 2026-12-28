import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { QuestionsService } from './questions.service';
import { ListQuestionsQueryDto } from './dto/list-questions.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';
import { UpdateQuestionDto } from './dto/update-question.dto';
import type { AuthenticatedRequest } from '../common/types/authenticated-request';

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.TEACHER)
export class QuestionsController {
  constructor(private readonly questionsService: QuestionsService) {}

  @Get('question-sources')
  async getQuestionSources(@Request() req: AuthenticatedRequest) {
    return this.questionsService.listSources(req.user.sub);
  }

  @Get('temas')
  async getTemas(@Request() req: AuthenticatedRequest) {
    return this.questionsService.listTemas(req.user.sub);
  }

  @Get('questions')
  async getQuestions(
    @Query() query: ListQuestionsQueryDto,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.questionsService.listQuestions(req.user.sub, query.tema);
  }

  @Patch('questions/:id')
  async updateQuestion(
    @Param('id') id: string,
    @Body() dto: UpdateQuestionDto,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.questionsService.updateQuestion(id, req.user.sub, dto);
  }

  @Delete('questions/:id')
  async deleteQuestion(
    @Param('id') id: string,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.questionsService.deleteQuestion(id, req.user.sub);
  }
}

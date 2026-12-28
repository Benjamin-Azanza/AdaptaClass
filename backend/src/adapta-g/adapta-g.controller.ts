import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  UseGuards,
  Request,
} from '@nestjs/common';
import { AdaptaGService } from './adapta-g.service';
import {
  AnswerDto,
  ChannelAuthDto,
  CreateRoomDto,
  MiniGameTickDto,
} from './dto/adapta-g.dto';
import { RolesGuard } from '../auth/guards/roles.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';
import type { AuthenticatedRequest } from '../common/types/authenticated-request';

@Controller('adapta-g')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AdaptaGController {
  constructor(private readonly adaptaGService: AdaptaGService) {}

  @Get(':pin')
  @Roles(Role.TEACHER, Role.STUDENT)
  async getRoomState(
    @Request() req: AuthenticatedRequest,
    @Param('pin') pin: string,
  ) {
    return this.adaptaGService.getRoomState(pin, req.user.sub);
  }

  @Post('pusher-auth')
  @Roles(Role.TEACHER, Role.STUDENT)
  async authorizeChannel(
    @Request() req: AuthenticatedRequest,
    @Body() dto: ChannelAuthDto,
  ) {
    return this.adaptaGService.authorizeChannel(
      dto.socket_id,
      dto.channel_name,
      req.user.sub,
    );
  }

  @Post('create')
  @Roles(Role.TEACHER)
  async createRoom(
    @Request() req: AuthenticatedRequest,
    @Body() dto: CreateRoomDto,
  ) {
    return this.adaptaGService.createRoom(req.user.sub, dto);
  }

  @Post(':pin/join')
  @Roles(Role.STUDENT)
  async joinRoom(
    @Request() req: AuthenticatedRequest,
    @Param('pin') pin: string,
  ) {
    return this.adaptaGService.joinRoom(pin, req.user.sub);
  }

  @Post(':pin/start-minigame')
  @Roles(Role.TEACHER)
  async startMiniGame(
    @Request() req: AuthenticatedRequest,
    @Param('pin') pin: string,
  ) {
    return this.adaptaGService.startMiniGame(pin, req.user.sub);
  }

  @Post(':pin/minigame-tick')
  @Roles(Role.STUDENT)
  async miniGameTick(
    @Request() req: AuthenticatedRequest,
    @Param('pin') pin: string,
    @Body() dto: MiniGameTickDto,
  ) {
    return this.adaptaGService.miniGameTick(pin, req.user.sub, dto.points);
  }

  @Post(':pin/start-question')
  @Roles(Role.TEACHER)
  async startQuestion(
    @Request() req: AuthenticatedRequest,
    @Param('pin') pin: string,
  ) {
    return this.adaptaGService.startNextQuestion(pin, req.user.sub);
  }

  @Post(':pin/answer')
  @Roles(Role.STUDENT)
  async answerQuestion(
    @Request() req: AuthenticatedRequest,
    @Param('pin') pin: string,
    @Body() dto: AnswerDto,
  ) {
    return this.adaptaGService.answerQuestion(
      pin,
      req.user.sub,
      dto.answerIndex,
    );
  }
}

import { Module } from '@nestjs/common';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { RedisDraftService } from './redis-draft.service';
import { AiThrottlerGuard } from './ai-throttler.guard';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { QuestionsModule } from '../questions/questions.module';

@Module({
  imports: [PrismaModule, AuthModule, QuestionsModule],
  controllers: [AiController],
  providers: [AiService, RedisDraftService, AiThrottlerGuard],
  exports: [AiService],
})
export class AiModule {}

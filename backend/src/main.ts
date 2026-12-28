import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { corsOrigins } from './common/security/cors';
import { securityHeaders } from './common/security/headers';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);
  const isProd = config.get<string>('NODE_ENV') === 'production';

  app.enableCors({
    origin: corsOrigins(isProd, config.get<string>('FRONTEND_URL')),
    credentials: true,
  });
  app.use(securityHeaders(isProd));
  configureApp(app);

  const port = config.getOrThrow<number>('PORT');
  await app.listen(port, '0.0.0.0');
  new Logger('Bootstrap').log(`Listening on port ${port}, prefix /api`);
}

void bootstrap();

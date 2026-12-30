import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { PrismaService } from '../../src/prisma/prisma.service';
import { PusherService } from '../../src/pusher/pusher.service';

export async function createTestApp() {
  const pusher = {
    triggerEvent: jest.fn().mockResolvedValue(undefined),
    authorizeChannel: jest.fn().mockReturnValue({ auth: 'test:signature' }),
  };
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PusherService)
    .useValue(pusher)
    .compile();
  const app: INestApplication<App> = moduleRef.createNestApplication();
  configureApp(app);
  // Without an open port, Supertest opens and closes the server on every request,
  // which resets the other requests a test sends at the same time.
  await app.listen(0, '127.0.0.1');
  return { app, prisma: app.get(PrismaService), pusher };
}

/** Empties every table so no test depends on data left by another. */
export async function resetDatabase(prisma: PrismaService): Promise<void> {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  const list = tables.map((t) => `"${t.tablename}"`).join(', ');
  // Table names come from the database catalog, not from input.
  await prisma.$executeRawUnsafe(`TRUNCATE ${list} CASCADE`);
}

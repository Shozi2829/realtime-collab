import { LogLevel } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const logLevels: LogLevel[] = ['log', 'error', 'warn', 'debug', 'verbose'];
  const app = await NestFactory.create(AppModule, { logger: logLevels });
  app.enableCors({ origin: 'http://localhost:5173', credentials: true });
  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  console.log(`Backend listening on http://localhost:${port}`);
}
bootstrap();

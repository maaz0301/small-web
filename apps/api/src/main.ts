import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { json } from 'express';
import { appModule, validationPipe } from './app';

async function bootstrap() {
  const uri = process.env.MONGO_URI ?? 'mongodb://127.0.0.1:27017/smallweb';
  const app = await NestFactory.create(appModule(uri), { bodyParser: false });
  app.use(json({ limit: '1mb' }));
  app.setGlobalPrefix('api');
  app.useGlobalPipes(validationPipe());
  app.enableCors({ origin: [/^http:\/\/(localhost|127\.0\.0\.1):3000$/] });
  const port = Number(process.env.PORT ?? 4000);
  await app.listen(port);
  console.log(`API on :${port}  (db ${uri})`);
}
bootstrap();

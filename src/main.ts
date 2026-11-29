import { join } from 'path';
import { NestFactory } from '@nestjs/core';
import {
  DocumentBuilder,
  SwaggerDocumentOptions,
  SwaggerModule,
} from '@nestjs/swagger';
import { NestExpressApplication } from '@nestjs/platform-express';
import { useContainer, ValidationError } from 'class-validator';
import { HttpException, RequestMethod, ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { corsOrigin } from './cors-origin';
import { attachSocketProxy } from './shared/infrastructure/socket/socket-proxy';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.enableCors({ origin: corsOrigin() });
  app.setGlobalPrefix('api', {
    exclude: [{ path: 'metrics', method: RequestMethod.GET }],
  });
  attachSocketProxy(app);

  const config = new DocumentBuilder()
    .addBearerAuth()
    .setTitle('bet-herox BFF')
    .setDescription(
      'Public API of the process on port 3003. Routes are under /api. This UI is /docs. Send Authorization: Bearer <token> where the operation has a lock. The account id is taken from the token.',
    )
    .setVersion('2')
    .addTag('auth')
    .addTag('heroes')
    .addTag('matches')
    .addTag('bets')
    .addTag('user-heroes')
    .addTag('elo-matches')
    .addTag('gems')
    .build();
  const options: SwaggerDocumentOptions = {
    operationIdFactory: (controllerKey: string, methodKey: string) => methodKey,
  };
  const document = SwaggerModule.createDocument(app, config, options);
  SwaggerModule.setup('docs', app, document);

  app.useStaticAssets(join(__dirname, '..', 'public'));
  app.setBaseViewsDir(join(__dirname, '..', 'views'));
  app.setViewEngine('hbs');

  useContainer(app.select(AppModule), { fallbackOnErrors: true });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
      errorHttpStatusCode: 422,
      exceptionFactory: (validationErrors: ValidationError[] = []) => {
        if (validationErrors.length) {
          const validate = validationErrors.map((val: ValidationError) => {
            return { [val.property]: Object.values(val.constraints) };
          });
          return new HttpException(validate, 422);
        }
      },
    }),
  );

  await app.listen(3003);
}
void bootstrap().then(() =>
  console.log('Server started localhost:3003/api...'),
);

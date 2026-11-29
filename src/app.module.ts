import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { GraphQLModule } from '@nestjs/graphql';
import { ApolloDriverConfig } from '@nestjs/apollo';
import { MailerModule } from '@nestjs-modules/mailer';
import { HandlebarsAdapter } from '@nestjs-modules/mailer/dist/adapters/handlebars.adapter';

// Feature modules (BFF edge)
import { IdentityModule } from './modules/identity/identity.module';
import { CatalogClientModule } from './modules/catalog-client/catalog-client.module';
import { HouseBettingModule } from './modules/betting/house-betting.module';
import { RankingModule } from './modules/ranking/ranking.module';

// Config
import GraphqlConfig from './config/graphql.config';
import { MetricsController } from './metrics.controller';

@Module({
  imports: [
    // Global config
    ConfigModule.forRoot({
      envFilePath: '.env',
      isGlobal: true,
    }),
    // GraphQL (keep same config as before until nothing calls hello/signIn/signup)
    GraphQLModule.forRoot<ApolloDriverConfig>(GraphqlConfig.getConfig()),
    // Mail (kept out of the request path)
    MailerModule.forRoot({
      transport: {
        host: 'localhost',
        port: 1025,
        ignoreTLS: true,
        secure: false,
        auth: {
          user: process.env.MAILDEV_INCOMING_USER ?? 'MAILDEV_INCOMING_USER',
          pass: process.env.MAILDEV_INCOMING_PASS ?? 'MAILDEV_INCOMING_PASS',
        },
      },
      defaults: { from: '"nest-modules" <modules@nestjs.com>' },
      template: {
        dir: __dirname + '/templates',
        adapter: new HandlebarsAdapter(),
        options: { strict: true },
      },
    }),
    // Feature bounded contexts (HTTP clients to the 6 services)
    IdentityModule,
    CatalogClientModule,
    HouseBettingModule,
    RankingModule,
  ],
  controllers: [MetricsController],
  providers: [],
})
export class AppModule {}

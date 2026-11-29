# Dead code plan

Steps 1 to 4 are done. The trees in the table are gone. Packages that no source file imported are gone too. `apollo-server-express` and `@nestjs/platform-socket.io` stay, because GraphQL and the socket gateway load them at runtime. `AppModule` still loads the HTTP clients, GraphQL, and mail. This deletion did not change a public route, a service, or the cluster.

[bff-plan.md](./bff-plan.md) stays the authority for the public edge. This file owns only the deletion.

## What is leftover

The BFF controllers call `AccountClient`, `CatalogClient`, `HouseBettingClient`, and `RosterClient`. The old handlers, TypeORM repositories, and the in-process combat path sat beside those controllers.

| Tree | Why it is leftover |
|---|---|
| `src/modules/ranking/application`, `domain`, `infrastructure` | The ranking controllers call `RosterClient`. |
| `src/modules/ranking/presentation/http/dtos/level-up.dto.ts` | No file imports it. |
| `src/modules/identity/application`, `domain`, `infrastructure/persistence`, `infrastructure/redis-granted-day.ts` | Sign-up and sign-in call `AccountClient`. |
| `src/modules/identity/infrastructure/auth/roles.guard.ts`, `gql-auth.guard.ts`, `password-hasher.ts` | The live auth files do not import them. |
| `src/config/jwt.config.ts` | `JwtModule.register({})` does not use it. |
| `src/modules/betting/domain` | The stake and match controllers call `HouseBettingClient`. |
| `src/modules/ledger` | Only the old identity and ranking handlers inject it. |
| `src/modules/combat` | House betting and roster run their own copies under `apps/`. |
| `src/common`, `src/master`, `src/redis` | No live module imports them. |
| `src/socket`, `socket-cli.json` | A second Nest process on port 3333. `AppModule` does not start it. |
| `src/app.controller.ts`, `src/app.service.ts` | `AppModule` does not register them. The controller serves `ping` and a MathJax page. |
| `src/shared/infrastructure` except `socket-proxy.ts` and its spec | The CQRS gateway, TypeORM, Redis, and Bull modules. The proxy is the live socket path. |
| `src/shared/constants`, `src/shared/pipes` | Only the gateway and the old handlers import them. |
| `src/config/typeorm.config.ts`, `redis.config.ts`, `queue.config.ts` | Only those unloaded modules import them. |
| `src/shared/infrastructure/socket/notification.spec.ts` | It reads the gateway source. The live notification tests sit in `apps/notification`. |

`package.json` had `socket:dev`, `console` (the file `src/core/consoles/console.ts` was already gone), and `migration:*` / `schema:*`. Those scripts targeted the monolith TypeORM CLI. The six services create their tables in code. Step 2 removed the scripts.

## What stays

- The presentation controllers, their DTOs that a controller imports, the four clients, `JwtStrategy`, `JwtGuard`, the auth rate limit, and `AuthResolver`.
- GraphQL `hello`, `signIn`, and `signup`. Mail stays loaded and off the request path, as the BFF plan left it.
- `src/shared/infrastructure/socket/socket-proxy.ts` and `socket-proxy.spec.ts`.
- `src/config/graphql.config.ts`.
- `apps/**` and `libs/**`, including the combat engines in house betting and roster.
- `k8s/`. The deploy guide names that directory as the earlier set. Applying it replaces the claims.
- `docs/domain/v1` and `docs/record`. Those pages keep the paths of the day they were written.

## Step 1. The old handlers

Delete the ranking, identity, betting, ledger, and combat rows in the table, including the unused level-up DTO and `jwt.config.ts`.

Keep `ranking.module.ts` and the three ranking controllers. Keep `identity.module.ts`, `jwt.strategy.ts`, `jwt.guard.ts`, `jwt.guard.spec.ts`, `auth.controller.ts`, `credentials.dto.ts`, `auth-rate-limit.guard.ts`, and `auth.resolver.ts`. Keep `house-betting.module.ts` and `src/modules/betting/presentation`.

These trees import each other. Delete them in one step so `nest build` is not left on a missing import.

Done when `nest build` passes and a search for `modules/combat`, `modules/ledger`, and `ranking/application` under `src/` finds nothing.

## Step 2. The unloaded process

Delete `src/common`, `src/master`, `src/redis`, `src/socket`, `src/app.controller.ts`, `src/app.service.ts`, and `socket-cli.json`.

Delete `src/shared/infrastructure/database`, `redis`, `queue`, and the socket gateway, consumer, and module. Leave `socket-proxy.ts` and `socket-proxy.spec.ts`. Delete `notification.spec.ts` in the same step, because it opens the gateway file.

Delete `src/shared/constants`, `src/shared/pipes`, and the three config files named above.

Remove the `socket:dev`, `console`, `migration:compare`, `migration:run`, `migration:revert`, `schema:drop`, and `schema:sync` scripts from `package.json`.

Done when `nest build` passes and `rg "socket-io.app|DatabaseModule|CombatModule" src package.json` finds nothing.

## Step 3. The pages that still describe this process

In [bff-plan.md](./bff-plan.md), steps 4 and 5 still say the CQRS gateway and `src/socket` are on disk. After the deletion, those sentences name this plan as the deletion and describe the proxy as the socket path.

Leave the version 1 pages and `docs/record` unchanged. A link in the evaluation snapshot points at a file this plan deletes. That link stays, because the snapshot is the review of that day.

Done when a present-tense sentence in `docs/system` and `docs/operations` does not say the BFF process runs combat, the CQRS gateway, or TypeORM against `bet_herox`.

## Step 4. Prove the edge still builds

Run `npx tsc -p tsconfig.services.json --noEmit`, `npx nest build`, and `npx jest --rootDir . --testRegex "src/.*\\.spec\\.ts$" --no-coverage`.

Do not rebuild an image, helm upgrade, or restart a pod. The running containers already contain the previous build. A deleted file changes the next image, and that image is a later deploy.

Done when the three commands pass and `AppModule` still imports Identity, Catalog, House betting, Ranking, GraphQL, and mail.

## What this plan does not delete

- A public route, a DTO a controller still imports, or a service under `apps/`.
- GraphQL or `MailerModule`.
- The Helm charts, `k8s/`, or a volume.
- Handbook step 13.
- `.kiro/`. That directory is the old task list, and this plan does not edit it.

# BFF plan

The public game client already talks to the Nest process on port 3003, prefix `api`. That process is the edge. This plan turns it into a backend for frontend. It does not add a game rule, a seventh business service, or a new public API style.

[distributed-v2-plan.md](./distributed-v2-plan.md) stays the authority for the service cut. [handbook-coverage-plan.md](./handbook-coverage-plan.md) stays the authority for the handbook mechanisms. This file owns only the public edge. When it disagrees with those files about a game rule, those files win.

## What the BFF is

One process, for one game client: the Nest process already listening on port 3003. It is not a new service beside the six. It is the only process a browser or the game client may call.

It does four things:

1. It reads the signed-in account from the JWT. The account id in a body is not the caller.
2. It translates the client's field names into the service command, calls one service for a write, and returns that service's result.
3. It builds a screen from reads the client currently makes as separate calls.
4. It sends `x-internal-token` and, on a stake, `x-trace-id`. Neither value is a game rule. The token never appears in a response.

The JWT payload stays `{ user: { id, email, role } }`. Sign-in still asks the account service, then this process signs the token. The account service does not see the JWT.

## What the BFF is not

- It does not open, reveal, or settle a match. The house-betting clock stays in house betting.
- It does not debit, credit, or decide a payout, a level-up fee, or the login grant of 100. Callers still send an amount and an idempotency key to the ledger. The BFF does not read a balance in order to allow a stake.
- It does not simulate a fight, change Elo, or drop a gem.
- It does not read or write `bet_catalog`, `bet_ledger`, `bet_house_betting`, `bet_roster`, `bet_account`, or `bet_notification`.
- It does not store a session row. The JWT is the session.
- It is not a GraphQL gateway, an API-gateway product, or a second BFF for another client.

There is one HTTP client and one socket client. A web BFF and a mobile BFF are the same process until a second client exists.

## The edge today

The process on port 3003 already proxies the live routes. It also still boots GraphQL, mail, a combat module, a CQRS socket gateway, and its own database module. Those are not on the live game path. The live socket emitter is the notification service. The monolith gateway listens for in-process events that house betting no longer publishes here.

| Public route | Who is the caller | Service |
|---|---|---|
| `POST /api/auth/sign-up` | anonymous | account |
| `POST /api/auth/sign-in` | anonymous | account, then the BFF signs the JWT |
| `GET /api/auth/profile` | JWT | account |
| `GET /api/heroes` | anonymous | catalog |
| `GET /api/heroes/:id` | anonymous | catalog |
| `GET /api/matches/current` | anonymous | house betting |
| `GET /api/matches/history` | anonymous | house betting |
| `GET /api/matches/statistics` | anonymous | house betting |
| `GET /api/matches/:id` | anonymous | house betting, and today it returns the current match |
| `POST /api/bets` | JWT | house betting `placeStake` |
| `GET /api/bets` | JWT | house betting, one stake |
| `GET /api/user-heroes/me` | JWT | roster |
| `POST /api/user-heroes/claim` | JWT | roster |
| `POST /api/user-heroes/level-up/:id` | JWT | roster |
| `POST /api/user-heroes/allocate/:id` | JWT | roster |
| `POST /api/elo-matches/challenge` | JWT | roster |
| `GET /api/elo-matches/leaderboard` | anonymous | roster |
| `GET /api/elo-matches/history` | JWT | roster |
| `POST /api/gems/level-up` | JWT | roster |

GraphQL stays `Query.hello`, `signIn`, and `signup` until a later cleanup. It is not a BFF route. Do not add a field to it. Swagger stays mounted and is not a game route.

`POST /api/auth/sign-up` and `POST /api/auth/sign-in` stay HTTP 201. Sign-in still returns `{ token }`.

Public names stay as they are. The BFF maps them onto the service body. A service keeps its own names.

| Call | Names that stay |
|---|---|
| `POST /api/auth/sign-up`, `POST /api/auth/sign-in` | `email`, `password` |
| `POST /api/bets` | `match_id`, `hero_id`, `amount` |
| `GET /api/bets` | query `matchId`. The account id comes from the JWT |
| `GET /api/matches/statistics` | query `heroId`, forwarded. Query `orderBy` is accepted and ignored |
| `GET /api/matches/history` | query `page` and `limit` are accepted and ignored |
| `GET /api/elo-matches/leaderboard` | query `page` and `limit`, both forwarded |
| `POST /api/user-heroes/claim` | `heroId` |
| `POST /api/user-heroes/level-up/:id` | no body. `:id` is the owned-hero id |
| `POST /api/user-heroes/allocate/:id` | `atk_point`, `def_point`, `hp_point`, `spd_point`, `crit_rate_point` |
| `POST /api/elo-matches/challenge` | `competitor_id` |
| `POST /api/gems/level-up` | `type`, `level`, `spent` |

Socket names stay `betting`, `matching`, and `reward`. Rooms stay `match` for the first two and `all` for `reward`. `joinRoom` stays the client message and its ack is the room string. Notification does not emit `joinedRoom`. Notification remains the process that emits. The socket has no JWT. CORS stays open, as the notification gateway already allows every origin.

## Screens

A screen is a read the client paints in one place. A write is still one command. The BFF does not fan out a write.

| Screen | Reads | Empty, not an error |
|---|---|---|
| Sign-in and profile | account | — |
| Hero list and hero page | catalog | — |
| My hero | roster owned hero | no owned hero |
| House table | current public match, and the caller's stake when a JWT is present | no match, or no stake |
| Leaderboard | roster | empty list |
| Challenge history | roster | no owned hero, so an empty list |

`GET /api/matches/current` is the first composition. The public match fields stay. A signed-in caller also receives `myStake`. An anonymous caller receives `myStake: null`. House betting returns null when that account has no stake on the match, and that null is `myStake: null`. If the match read fails, the screen fails. If a JWT is present and the stake read fails, the screen fails. A failed stake read is not turned into `myStake: null`. The BFF does not invent a match.

`GET /api/bets` stays, so an existing client can still read the stake alone. Its query is `matchId`.

`POST /api/bets` stays one call. The BFF creates `x-trace-id` when the caller did not send one, sets the two-second deadline, and returns the `traceId` from house betting. The account id is `req.user.id`. A timeout in this process, before house betting answers, is 504 `{ error: 'deadline', traceId }` using the trace id of that call.

The house table does not include the balance, the winner, or the turn log while the match is `Open`. Those stay where they already are: the balance is in the ledger, and the hidden result stays in house betting.

## Errors

The BFF copies the status and the JSON body the service already chose. It does not turn a refusal into a success.

These mappings are presentation, not new rules:

| Case | Service result | Public result |
|---|---|---|
| Stake refused, or a second stake | house betting 409 | that body, with `traceId` |
| Stake `insufficient` | house betting 409 | that body, with `traceId` |
| Stake `missing` | house betting 404 | that body, with `traceId` |
| Stake busy or shed | 503 | 503, with `traceId` |
| Stake past the deadline, including a timeout in this process | 504 | 504 `{ error: 'deadline', traceId }` |
| Second claim | roster 409 `{ error: 'second-hero' }` | 409 with that body |

Today the second claim becomes HTTP 500 in this process because the client throws a domain error and nothing maps it. Step 2 below fixes that status. The owned-hero row stays one. The local stake timeout today omits `traceId`. Step 2 puts the trace id of that call on the 504 body.

These stay HTTP 500 in this plan. Mapping them, the register check, CORS, and the socket JWT are owned by [../operations/k8s-hardening-plan.md](../operations/k8s-hardening-plan.md):

- Level-up when the ledger says `insufficient` or `missing`.
- Allocate when roster says `cap`.
- Roster `points` and `gems`.
- Register when the email format is rejected.
- A catalog or house read that is not HTTP 200.

These stay as they are. This plan does not fix them:

- `GET /api/matches/:id` returns the current match.
- `GET /api/matches/history` ignores `page` and `limit`.
- `GET /api/matches/statistics` ignores `orderBy`. `heroId` is still forwarded.

## Steps

Do not start a step until the step before it meets its done line. Do not implement handbook step 13 in this work. The BFF calls the primary the services already use.

### Step 1. House table

This step edits the process on port 3003. It does not add a service.

`GET /api/matches/current` returns the current public match and `myStake`. The stake read uses the public field `id`.

- No `Authorization` header: the match, and `myStake: null`. No account id is sent.
- A header that does not validate is 401. No stake call.
- JWT, no stake: the match, and `myStake: null`. House betting returned null.
- JWT, one stake: the match, and the stake body house betting returned.
- No in-play match: the body stays the house result, `null`. Do not wrap it as `{ myStake: null }`.
- JWT present, and the stake read fails: the screen fails. Do not send `myStake: null` for that failure.

`GET /api/bets` is unchanged. `POST /api/bets` keeps one call. Its local 504 gains `traceId` in step 2.

Done when a signed-in player who has staked sees that stake on the current match, an anonymous call does not send an account id, a missing stake is `myStake: null`, a failed stake read fails the screen, and a second stake is still refused.

### Step 2. Status map

Map the second-claim response to 409 `{ error: 'second-hero' }`. Keep every status the stake path already returns, including 409, 503, and 504, and keep `traceId` on that body. A timeout in this process, before house betting answers, returns 504 `{ error: 'deadline', traceId }` with the trace id created for that call.

Done when a second claim leaves one owned hero and the HTTP status is 409, a refused stake still shows its trace id, and a timeout before house betting answers shows that same trace id.

### Step 3. My hero, unchanged writes

Leave claim, level-up, allocate, challenge, gem level-up, leaderboard, and history as one call each. Add no joined write.

Optional read, only after step 1 is proven: `GET /api/user-heroes/me` may include the gem stacks the roster already stores for that account. It does not call the ledger.

Done when each write still reaches one service, the account id still comes from the JWT, and a level-up fee is still decided in roster.

### Step 4. One socket origin

Today the live client connects to notification on port 3016. The socket on port 3003 is the CQRS gateway. House betting no longer publishes the events that gateway listens for, so a client on 3003 does not receive `betting`, `matching`, or `reward`. `src/socket` listens on port 3333 and is not imported by the application module, so it is not running.

The client connects to the public process on port 3003. That process proxies the socket.io connection to notification. Notification still emits. The BFF does not emit `betting`, `matching`, or `reward`, and it does not open a match when a client joins. `joinRoom` still answers with the room string. Do not emit `joinedRoom`. The socket still has no JWT. CORS stays open.

Payloads stay the ones notification already sends. `betting` carries `matchId`, `fighters`, and `openedAt`. `matching` carries `matchId`, `winnerId`, `turns`, and `phase`. `reward` carries `matchId` and `payouts`.

The monolith CQRS socket gateway is not this path. Do not wire it back to house betting.

Done when a client joined through port 3003 receives one `betting` event for a new match, a replayed public record does not emit a second time, `joinRoom` answers with the room string, and the event names and rooms are unchanged.

### Step 5. Slim the boot

After steps 1 to 4, remove from this process only what no public route and no socket uses: the in-process combat path, the CQRS socket gateway, and game writes to `bet_herox`. `src/socket` is already off the boot path. Leave it unloaded.

Keep GraphQL registered until nothing calls `hello`, `signIn`, or `signup`. Do not add types to it. Keep mail out of the request path.

The process still must not import `libs/`. Service payloads stay as local types. `nest build` still emits `dist/main.js`.

Done when the public routes in the table above still pass one end-to-end game: sign-in grants 100 once, claim, level-up, challenge, stake, reveal, settle, one payout, and the house table shows `myStake`.

## What this plan does not build

- A new route family, a version prefix, or a renamed public field. `heroId` on claim and `matchId` on `GET /api/bets` stay camel case.
- `joinedRoom`, a JWT on the socket, or a public route for `stakes/red`, `stakes/meter`, or the outbox.
- A balance on the house table, or a stake decision based on a balance read.
- Reveal or settle from the client.
- A BFF database, a server session store, or a copy of a hero, a stake, or a balance.
- GraphQL as the client API.
- Handbook step 13, a read replica, or a change to the etcd lease.
- A second game, an admin client, or a partner API.

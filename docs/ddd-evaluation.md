# Báo cáo Đánh giá DDD — `game-be` (`bet-herox`)

- **Ngày đánh giá:** 2026-11-28
- **Commit hiện tại:** `22701e4` (`feat: keep a level-up inside the transaction that raises the level`) + thay đổi đang staged chuyển `.kiro/specs/ddd-refactor/*.md` → `docs/ddd/*.md`
- **Kiểm tra thực tế trên codebase:**
  - `npm test -- --passWithNoTests`: **PASS — 18/18 suites, 48/48 tests**
  - `npm run build` (`nest build`): **PASS** (`tsconfig.json` bật `skipLibCheck: true`, build dự án sạch)

> **Nguyên tắc đánh giá của báo cáo này:** Tách bạch 3 nhóm riêng biệt:
> 1. **Đánh giá mô hình DDD & tài liệu thiết kế** (đối chiếu với các mục tiêu và nguyên tắc đã chốt trong `docs/ddd/`).
> 2. **Các lỗ hổng thật về concurrency, ranh giới context và tài liệu** (những chỗ code hoặc doc tự mâu thuẫn với invariant/quy tắc đã chốt).
> 3. **Lỗi ở biên HTTP / Presentation & vệ sinh repo** (không trộn vào điểm của domain model).

---

## 1. Đánh giá Mô hình DDD & Tài liệu (`docs/ddd/`)

### 1.1. Bảng chấm điểm đa tiêu chí (thuần theo chuẩn DDD & mô hình đã chốt)

| # | Tiêu chí | Điểm | Đánh giá |
|---|---|---:|---|
| 1 | **Strategic Design & Bounded Contexts** | **9.0 / 10** | Phân tách rõ Core (`Combat`), Supporting (`HouseBetting`, `Ranking`), Generic (`Ledger`), Reference Data (`HeroCatalog` qua `PublishedHero`), Technical (`Account`, `SocketGateway`). `HouseBetting` và `Ranking` tách biệt hoàn toàn (Separate Ways), giao tiếp qua `RewardsPaid`. |
| 2 | **Ubiquitous Language** | **9.0 / 10** | Thuật ngữ trong domain, application, tên bảng/cột và domain events đồng nhất với [ubiquitous-language.md](file:///Users/cuongpm/Documents/GitHub/game-be/docs/ddd/ubiquitous-language.md) (`HouseMatch`, `Open`/`Revealed`/`Settled`, `Stake`, `OwnedHero`, `Challenge`, `Gem`, `Fighter`, `Trait`, `Ledger`). Còn vài chuỗi thông báo lỗi cũ (`"Skill points"`) ở `OwnedHero` / `ExceedsLevelCapException`. |
| 3 | **Tactical Design (Aggregates, Entities, Domain Services)** | **8.5 / 10** | `CombatEngine`, `HouseMatch`, `OwnedHero` đóng gói invariant rõ ràng; `Challenge` và `Gem` gọn đúng kích thước invariant; repository chỉ giữ các method load/commit của aggregate root (`ChallengeRepository.record`, `OwnedHeroRepository.levelUp`, `GemRepository.levelUpGem`). |
| 4 | **Domain Purity & Dependency Direction** | **9.0 / 10** | 100% file trong `src/modules/*/domain/` không import `@nestjs/*`, `typeorm`, `bull`, `bcrypt`, `ioredis`. Ports (`Ledger`, `Clock`, `GrantedDay`, `Roll`, `RandomSource`) và Query interfaces (`HouseMatchQuery`, `StakeQuery`, `LeaderboardQuery`, `HeroReadStore`) tách khỏi repository interfaces. |
| 5 | **Concurrency & Transaction Boundaries** | **7.5 / 10** | `Ledger` dùng atomic conditional update (`balance >= ?`, `balance IS NOT NULL`); `placeStake` và `settle` khóa `FOR UPDATE` + transaction; `open` dùng `GET_LOCK`; `levelUp` (`22701e4`) đã gom debit + nâng cấp vào 1 transaction. Tuy nhiên còn lỗ hổng race condition ở `levelUpIn`, `claim`, `gem`, `reveal`, `challenge`. |
| 6 | **CQRS & Domain Events** | **8.5 / 10** | Đọc qua Query interfaces/Read Stores, ghi qua Aggregate Repositories; domain events được publish sau khi transaction commit trên in-process `EventBus`. |
| 7 | **Tài liệu `docs/ddd/`** | **8.5 / 10** | Phân quyền quyết định rõ theo từng chủ đề trong [docs/ddd/README.md](file:///Users/cuongpm/Documents/GitHub/game-be/docs/ddd/README.md); lý thuyết và bản đồ context sắc nét. Còn 2 câu lỗi thời tự mâu thuẫn trong [refactor-plan.md](file:///Users/cuongpm/Documents/GitHub/game-be/docs/ddd/refactor-plan.md). |
| | **Điểm mô hình DDD trung bình** | **8.6 / 10** | **Tốt — mô hình DDD và tài liệu thiết kế chặt chẽ, nhất quán.** Các điểm cần sửa chủ yếu nằm ở khóa concurrency DB và biên HTTP (mục 3 & 4). |

---

## 2. Ghi nhận các quyết định thiết kế đã chốt (không coi là lỗi)

Các lựa chọn dưới đây là thiết kế có chủ đích trong `docs/ddd/`, phù hợp với phạm vi sản phẩm và không bị tính là khuyết điểm của mô hình DDD:

1. **Phân quyền tài liệu theo chủ đề ([docs/ddd/README.md](file:///Users/cuongpm/Documents/GitHub/game-be/docs/ddd/README.md)):** Mỗi file thắng đúng loại quyết định của nó (`domain-theory.md` về định nghĩa, `strategic-design.md` về context, `concepts.md` về phân loại & quy tắc, `ubiquitous-language.md` về từ vựng, `tactical-design.md` về events/invariants/aggregates/repositories); `refactor-plan.md` chỉ quy định thứ tự thực hiện.
2. **Công thức ở `concepts.md`, áp dụng tại Command Handler:** Phí `2^(level + 1)` trong `LevelUpOwnedHeroHandler` và `nextElo` trong `ChallengeHandler` đi theo `tactical-design.md` (command áp dụng công thức, repository commit).
3. **Không bọc Value Object cho `AccountId`, `Elo`, `amount`:** `AccountId` là `number` do Account định nghĩa, `Elo` là `number` trên `OwnedHero`, `amount` là số nguyên — mô hình không cần VO riêng để giữ invariant.
4. **`Challenge` và `Gem` là root gọn:** `Challenge` chỉ ghi nhận kết quả 1 `simulate` (không giữ Elo); `Gem` là 1 stack `(accountId, type, level, available)` và `levelUpGem` commit 2 stack trong 1 transaction.
5. **Kiểm tra `Stake` ở `HouseMatch.placeStake`:** Root không cần nạp toàn bộ `Stake` vào memory; [placeStakeIn](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/betting/infrastructure/persistence/typeorm/house-match.statements.ts#L30-L48) kiểm tra tồn tại rồi truyền `Stake` marker vào `match.placeStake(...)` để thực thi invariant tại root, kết hợp unique constraint `one_stake_per_account` trên bảng `stakes`.
6. **Class TypeORM implement cả Repository và Query interface:** Việc tách interface (`HouseMatchRepository` vs `HouseMatchQuery`, `OwnedHeroRepository` vs `LeaderboardQuery`, `IHeroRepository` vs `HeroReadStore`) và dùng `useExisting` trong module là cách nối đã chốt.
7. **Hạ tầng kỹ thuật & giao tiếp:**
   - `JwtGuard` là hạ tầng xác thực, không làm rò rỉ model `Account` vào `betting` hay `ranking`.
   - Các HTTP paths `/bets`, `/user-heroes`, `/elo-matches` được giữ để tương thích client, controller dịch sang command/query mang từ vựng domain.
   - `OpenHouseMatchHandler` giữ việc lên lịch BullMQ 2 phút / 5 phút trực tiếp (không cần `MatchSchedulePort`).
   - Publish event sau commit trên `EventBus` trong process (không dùng Outbox).
   - Bảng map Domain Exception → HTTP status thuộc Presentation, không thuộc `tactical-design.md`.
   - `tsc --noEmit` báo lỗi bên trong `node_modules/fast-check/lib/types57/fast-check.d.ts` không phải lỗi build của dự án (`skipLibCheck: true` và `nest build` pass).

---

## 3. Các lỗ hổng thật về Concurrency, Ranh giới Context & Tài liệu

### 3.1. Lỗ hổng Concurrency & Invariants
1. **Stale read trong [levelUpIn](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/ranking/infrastructure/persistence/typeorm/level-up.in.ts) + [LevelUpOwnedHeroHandler](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/ranking/application/commands/level-up-owned-hero/level-up-owned-hero.handler.ts#L23-L32):**
   - `hero` được đọc trước transaction và `levelUpIn` không khóa dòng `owned_heroes` (`FOR UPDATE`) cũng không cập nhật có điều kiện `WHERE id = ? AND level = ?`. Hai request `levelUp` đồng thời trên cùng hero có thể cùng đọc `level = 0`, cùng trừ `fee = 2` (mất tổng `4`), rồi cùng ghi `level = 1`.
2. **Thiếu DB unique index chốt cuối cho `OwnedHero` và `Gem`:**
   - [OwnedHeroOrmEntity](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/ranking/infrastructure/persistence/typeorm/owned-hero.orm-entity.ts) chưa có `@Unique(['account_id'])` → 2 request `claim` song song đều qua được check `findByAccountId` và có thể tạo 2 `OwnedHero` cho cùng 1 account.
   - [GemOrmEntity](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/ranking/infrastructure/persistence/typeorm/gem.orm-entity.ts) chưa có `@Unique(['account_id', 'type', 'level'])` → khi stack chưa có dòng trong DB, `SELECT ... FOR UPDATE` trong [gem.statements.ts](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/ranking/infrastructure/persistence/typeorm/gem.statements.ts#L10-L25) không khóa được dòng chưa tồn tại, có thể chèn trùng 2 stack cùng `(account_id, type, level)`.
3. **Thiếu conditional update trong [RevealHouseMatchHandler](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/betting/application/commands/reveal-house-match/reveal-house-match.handler.ts#L22-L28):**
   - Đọc `findById`, gọi `match.reveal()`, rồi chạy `save(match)` (`UPDATE house_matches SET ... WHERE id = ?`) không kiểm tra `AND phase = 'Open'`. Nếu hai job reveal chạy trùng lúc, cả hai có thể cùng publish `FightRevealed` (kết quả trận không bị simulate lại).
4. **Lost update tiềm ẩn ở [ChallengeHandler](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/ranking/application/commands/challenge/challenge.handler.ts#L39-L79):**
   - `home` và `away` được đọc trước khi vào `challenges.record(...)` mà không khóa dòng `FOR UPDATE`, nên 2 trận challenge đồng thời liên quan cùng 1 hero có thể ghi đè Elo của nhau.

### 3.2. Lệch ranh giới SQL
1. **[OpenBalance](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/identity/infrastructure/open-balance.ts) đặt sai context:**
   - File này nằm trong `identity/infrastructure` nhưng chạy câu SQL `UPDATE accounts SET balance = 0 WHERE id = ? AND balance IS NULL`. Theo [strategic-design.md](file:///Users/cuongpm/Documents/GitHub/game-be/docs/ddd/strategic-design.md#L196), SQL thao tác `accounts.balance` thuộc về `ledger`. Cần dời hàm/method này sang `Ledger` (cột `accounts.balance` vẫn giữ nguyên trên bảng).
2. **Coupling truy vấn vật lý sang bảng `heroes` ở [TypeOrmHouseMatchRepository.findStatistics](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/betting/infrastructure/persistence/typeorm/house-match.repository.ts#L148-L199):**
   - Câu SQL query của `HouseMatchQuery` đang JOIN trực tiếp sang bảng `heroes` của `hero-catalog`.

### 3.3. Lỗi trong Tài liệu
1. **[refactor-plan.md](file:///Users/cuongpm/Documents/GitHub/game-be/docs/ddd/refactor-plan.md#L29) & [L39](file:///Users/cuongpm/Documents/GitHub/game-be/docs/ddd/refactor-plan.md#L39):**
   - Dòng 29 viết `users.balance` (mâu thuẫn với `accounts.balance` ở dòng 9, 31 và code).
   - Dòng 39 viết `The mapper keeps PENDING, BETTING, FIGHTING, and END in the column` (mâu thuẫn với `Open, Revealed, and Settled` ở dòng 9 của chính file này, `strategic-design.md`, `ubiquitous-language.md` và `HouseMatchOrmEntity`).
2. **Chuỗi lỗi còn dùng từ cũ:** [OwnedHero.allocatePoints](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/ranking/domain/owned-hero.ts#L182) và [ExceedsLevelCapException](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/ranking/domain/exceptions/exceeds-level-cap.exception.ts#L4) vẫn ghi `"Skill points"` / `"Skill point"` thay vì `"Allocated points"`.
3. **[README.md](file:///Users/cuongpm/Documents/GitHub/game-be/README.md) ở gốc repo:** Vẫn là README mẫu của NestJS starter. (Lưu ý: `.kiro/specs/ddd-refactor/tasks.meta.json` thuộc lịch sử task của Kiro nên nằm đúng chỗ của công cụ.)

---

## 4. Các lỗi ở biên HTTP / Presentation & Vệ sinh Codebase

*(Các mục dưới đây là lỗi triển khai ở biên HTTP và code legacy chưa dọn, tách riêng khỏi điểm của domain model.)*

1. **`GET /matches/:id` sai nghiệp vụ ([HouseMatchController.getById](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/betting/presentation/http/house-match.controller.ts#L58-L64)):** Bỏ qua param `:id` và gọi `GetCurrentHouseMatchQuery()`.
2. **`GET /matches/history` sai nghiệp vụ ([GetHouseMatchHistoryHandler](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/betting/application/queries/get-house-match-history/get-house-match-history.handler.ts#L19-L21)):** Nhận `page`, `limit` nhưng lại gọi `this.matches.findStatistics()` thay vì trả lịch sử trận đấu có phân trang.
3. **`GET /auth/profile` lộ dữ liệu nhạy cảm ([GetAccountHandler](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/identity/application/queries/get-account/get-account.handler.ts#L19-L21)):** Trả thẳng instance `Account`, khiến JSON serialize cả thuộc tính `passwordHash`.
4. **Thiếu mapping Domain Exceptions → HTTP 4xx ở biên HTTP:** `StakeRefusedException`, `InsufficientBalanceException`, `MissingBalanceException`, `ExceedsLevelCapException`, `SecondClaimRefusedException`, `UnknownTraitException` kế thừa `Error` thuần nên Nest biến thành `500 Internal Server Error` nếu không có Nest Exception Filter (trong khi một số handler khác đã tự ném `HttpException` cho `403`/`404`).
5. **GraphQL & Legacy code ngoài `AppModule`:**
   - [AuthResolver](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/identity/presentation/graphql/auth.resolver.ts) chưa được đăng ký trong `IdentityModule`.
   - Các thư mục/file cũ không nối vào `AppModule` vẫn còn trong `src/`: `src/common/`, `src/master/master.service.ts`, `src/redis/redis.controller.ts`, `src/socket/` (`socket-cli.json`), `src/app.controller.ts`, `src/app.service.ts`.

---

## 5. Danh sách việc cần làm theo mức độ ưu tiên

1. **P0 — Lỗi HTTP & Bảo mật:**
   - Sửa `GET /matches/:id`, `GET /matches/history`, và map DTO không chứa `passwordHash` cho `GET /auth/profile`.
   - Thêm Nest `ExceptionFilter` ở Presentation để chuyển toàn bộ Domain Exceptions sang HTTP `400`/`404`/`409`/`422`.
2. **P0 — Khóa Concurrency & DB Constraints:**
   - Bổ sung `@Unique(['account_id'])` trên `OwnedHeroOrmEntity` và `@Unique(['account_id', 'type', 'level'])` trên `GemOrmEntity`.
   - Thêm `FOR UPDATE` hoặc conditional update `WHERE id = ? AND level = ?` trong `levelUpIn`; thêm `WHERE id = ? AND phase = 'Open'` + check `affectedRows` cho `reveal` (trước khi publish `FightRevealed`); khóa `FOR UPDATE` hai `OwnedHero` trong `Challenge`.
3. **P1 — Dời SQL & Sửa Tài liệu:**
   - Dời câu SQL của [OpenBalance](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/identity/infrastructure/open-balance.ts) từ `identity` sang `ledger`.
   - Sửa 2 câu cũ trong [refactor-plan.md](file:///Users/cuongpm/Documents/GitHub/game-be/docs/ddd/refactor-plan.md) (`users.balance` → `accounts.balance`, bỏ `PENDING, BETTING, FIGHTING, and END`), sửa wording `"Skill points"` → `"Allocated points"`, và cập nhật [README.md](file:///Users/cuongpm/Documents/GitHub/game-be/README.md) gốc.
4. **P2 — Dọn legacy & bổ sung test:**
   - Xóa `src/common/`, `src/master/`, `src/redis/`, `src/socket/`, `src/app.controller.ts`, `src/app.service.ts` (và xử lý `AuthResolver` nếu còn dùng GraphQL).
   - Bổ sung test cho các handler chưa có test (`PlaceStakeHandler`, `RevealHouseMatchHandler`, `SettleHouseMatchHandler`, `OpenHouseMatchHandler`, `ChallengeHandler`, `AllocatePointsHandler`, `LevelUpGemHandler`).

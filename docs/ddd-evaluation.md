# Báo cáo Đánh giá Toàn diện DDD (Code đã commit, Code chưa commit & Tài liệu) — `game-be` (`bet-herox`)

- **Ngày đánh giá:** 2026-11-28
- **Nhánh / Trạng thái Git:** `feat/ddd` — commit `ca7acff` + **các thay đổi chưa commit trong working tree** (bao gồm `level-up.in.ts`, `level-up.in.spec.ts`, cập nhật ở `ranking/` và 5 file `.kiro/specs/ddd-refactor/*.md`)
- **Kiểm tra đã chạy thực tế:**
  - `npm test -- --passWithNoTests`: **PASS — 18/18 suites, 48/48 tests**
  - `npm run build` (`nest build`): **PASS**
  - `npx tsc --noEmit`: **FAIL — 12 lỗi TS** tại `node_modules/fast-check/lib/types57/fast-check.d.ts` (do `typescript ^4.3.5` không tương thích cú pháp `const T` của `fast-check ^4.11.0`)

---

## 1. Đánh giá riêng phần Code & Tài liệu CHƯA COMMIT (Working Tree)

### 1.1. Những file đang thay đổi / mới thêm chưa commit
- **Code mới / sửa:**
  - `??` [level-up.in.ts](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/ranking/infrastructure/persistence/typeorm/level-up.in.ts) & [level-up.in.spec.ts](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/ranking/infrastructure/persistence/typeorm/level-up.in.spec.ts)
  - `M` [level-up-owned-hero.handler.ts](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/ranking/application/commands/level-up-owned-hero/level-up-owned-hero.handler.ts) & [level-up-owned-hero.handler.spec.ts](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/ranking/application/commands/level-up-owned-hero/level-up-owned-hero.handler.spec.ts)
  - `M` [owned-hero.repository.ts (domain)](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/ranking/domain/repositories/owned-hero.repository.ts) & [owned-hero.repository.ts (infra)](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/ranking/infrastructure/persistence/typeorm/owned-hero.repository.ts)
  - `M` [challenge.repository.ts (domain)](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/ranking/domain/repositories/challenge.repository.ts) & [challenge.repository.ts (infra)](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/ranking/infrastructure/persistence/typeorm/challenge.repository.ts)
  - `M` [gem.repository.ts (domain)](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/ranking/domain/repositories/gem.repository.ts), [gem.repository.ts (infra)](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/ranking/infrastructure/persistence/typeorm/gem.repository.ts), [level-up-gem.handler.ts](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/ranking/application/commands/level-up-gem/level-up-gem.handler.ts)
- **Tài liệu sửa:**
  - `M` [concepts.md](file:///Users/cuongpm/Documents/GitHub/game-be/.kiro/specs/ddd-refactor/concepts.md)
  - `M` [refactor-plan.md](file:///Users/cuongpm/Documents/GitHub/game-be/.kiro/specs/ddd-refactor/refactor-plan.md)
  - `M` [strategic-design.md](file:///Users/cuongpm/Documents/GitHub/game-be/.kiro/specs/ddd-refactor/strategic-design.md)
  - `M` [tactical-design.md](file:///Users/cuongpm/Documents/GitHub/game-be/.kiro/specs/ddd-refactor/tactical-design.md)
  - `M` [ubiquitous-language.md](file:///Users/cuongpm/Documents/GitHub/game-be/.kiro/specs/ddd-refactor/ubiquitous-language.md)

### 1.2. Đánh giá chất lượng phần chưa commit
- **Điểm đạt được rất tốt:**
  1. **Sửa lỗi bảo mật & dual-write ở `levelUp`:** [LevelUpOwnedHeroHandler](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/ranking/application/commands/level-up-owned-hero/level-up-owned-hero.handler.ts#L27-L32) đã kiểm tra `hero.accountId !== command.accountId` (`403 Forbidden`) trước khi trừ tiền, đồng thời gộp `debitBalance` và `save(hero)` vào **1 DB transaction duy nhất** thông qua `ownedHeroes.levelUp(hero, cost)` và [levelUpIn](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/ranking/infrastructure/persistence/typeorm/level-up.in.ts).
  2. **Làm sạch hợp đồng Repository:** Bỏ `ChallengeRepository.save` (tránh lưu `Challenge` tách rời khỏi cập nhật Elo của 2 `OwnedHero`), đổi `GemRepository.levelUp` → `levelUpGem` để khớp Ubiquitous Language.
  3. **Đồng bộ Tài liệu ↔ Code:** Cả 5 file spec `.kiro/specs/ddd-refactor/*.md` được sửa đồng thời để phản ánh đúng quyết định `levelUp` dùng chung transaction, ownership check, `ChallengeRepository.record`, `GemRepository.levelUpGem`, và `Ledger.credit` (`balance IS NOT NULL`).
- **Điểm còn yếu trong chính phần code chưa commit:**
  1. **Stale-read race condition trong `levelUp`:** [LevelUpOwnedHeroHandler](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/ranking/application/commands/level-up-owned-hero/level-up-owned-hero.handler.ts#L23-L32) load `hero` bằng `findById` *trước* khi mở transaction trong `ownedHeroes.levelUp(hero, cost)`. Bên trong [levelUpIn](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/ranking/infrastructure/persistence/typeorm/level-up.in.ts#L6-L15), không có `SELECT ... FOR UPDATE` hay conditional update `WHERE id = ? AND level = ?`. Nếu 2 request `levelUp` đồng thời, cả 2 đều đọc `level = 0`, cùng trừ `fee = 2` (mất tổng `4`), nhưng đều ghi `level = 1`.
  2. **Mutate aggregate trong bộ nhớ trước khi DB save/commit:** `levelUpIn` gọi `hero.levelUp()` trước `saveHero(hero)`; nếu `saveHero` fail hoặc transaction rollback, object `hero` trong memory đã bị tăng `level` (dù HTTP request ngắn hạn không dùng lại reference này, nhưng làm sai tính bất biến khi test/tái sử dụng object).
  3. **Công thức `Math.pow(2, hero.level + 1)` và check ownership vẫn nằm ở Application Handler** thay vì nằm trên `OwnedHero`, và vẫn ném `HttpException` từ `@nestjs/common` trong Application layer.

---

## 2. Đánh giá hệ thống Tài liệu (`.kiro/specs/ddd-refactor/` & `README.md`)

### 2.1. Điểm mạnh của bộ tài liệu `.kiro/specs/ddd-refactor/`
1. **Cấu trúc phân quyền quyết định (Authority Hierarchy) rất chặt chẽ:** [README.md](file:///Users/cuongpm/Documents/GitHub/game-be/.kiro/specs/ddd-refactor/README.md) phân định rõ tài liệu nào là nguồn chân lý cho từng loại quyết định (`domain-theory.md` → `strategic-design.md` → `concepts.md` → `ubiquitous-language.md` → `tactical-design.md` → `refactor-plan.md`), tránh chồng chéo hoặc tranh cãi khi đối chiếu.
2. **Nền tảng lý thuyết DDD chuẩn mực:** [domain-theory.md](file:///Users/cuongpm/Documents/GitHub/game-be/.kiro/specs/ddd-refactor/domain-theory.md) bám sát Eric Evans (2003) & Vaughn Vernon (2013), tách rõ `Business → Domain → Rule (Invariant / Formula / State transition) → Data`, và phân biệt rõ những phần không phải domain (`Reference data` cho Catalog `Hero`, `Technical capability` cho `Account` & `Notification`, `Rule with no domain` cho `login grant`).
3. **Bản đồ chiến lược & từ vựng sắc nét:** [strategic-design.md](file:///Users/cuongpm/Documents/GitHub/game-be/.kiro/specs/ddd-refactor/strategic-design.md) và [ubiquitous-language.md](file:///Users/cuongpm/Documents/GitHub/game-be/.kiro/specs/ddd-refactor/ubiquitous-language.md) chỉ ra chính xác lý do chọn **Combat** làm Core Domain duy nhất, tách `HouseMatch` vs `Challenge`, `Hero` vs `OwnedHero` vs `Fighter`, và liệt kê phần *Corrections applied while translating* (mục 9) rất có giá trị về mặt kiến trúc.

### 2.2. Lỗi, mâu thuẫn nội bộ & độ lệch giữa Tài liệu và Code (Doc-vs-Code Drift)

#### A. Lỗi & thông tin lỗi thời ngay bên trong tài liệu
1. **Mâu thuẫn nội bộ về bảng số dư trong [refactor-plan.md](file:///Users/cuongpm/Documents/GitHub/game-be/.kiro/specs/ddd-refactor/refactor-plan.md#L29):**
   - Dòng 29 ghi: *"`debit` and `credit` are one conditional update on `users.balance` by `AccountId`"*, trong khi chính file đó (dòng 9, 31) và toàn bộ tài liệu khác + code đều dùng `accounts.balance`.
2. **Mâu thuẫn nội bộ về cột `house_matches.phase` trong [refactor-plan.md](file:///Users/cuongpm/Documents/GitHub/game-be/.kiro/specs/ddd-refactor/refactor-plan.md#L39):**
   - Dòng 39 ghi: *"The mapper keeps `PENDING`, `BETTING`, `FIGHTING`, and `END` in the column"*, mâu thuẫn với dòng 9 của chính file này, với [strategic-design.md](file:///Users/cuongpm/Documents/GitHub/game-be/.kiro/specs/ddd-refactor/strategic-design.md#L73), [ubiquitous-language.md](file:///Users/cuongpm/Documents/GitHub/game-be/.kiro/specs/ddd-refactor/ubiquitous-language.md#L20), và với [HouseMatchOrmEntity](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/betting/infrastructure/persistence/typeorm/house-match.orm-entity.ts#L27-L28) (lưu trực tiếp `Open`, `Revealed`, `Settled`).
3. **[README.md](file:///Users/cuongpm/Documents/GitHub/game-be/README.md) ở root dự án chưa được cập nhật:**
   - Vẫn là README mặc định của NestJS starter template, không có hướng dẫn chạy `bet-herox`, cấu trúc DDD hay liên kết tới `.kiro/specs/ddd-refactor/README.md`.
4. **[tasks.meta.json](file:///Users/cuongpm/Documents/GitHub/game-be/.kiro/specs/ddd-refactor/tasks.meta.json) mang tên khái niệm cũ:**
   - Lưu lịch sử task theo giai đoạn đầu (`HeroSnapshot`, `SkillStrategy`, `BettingMatch`, `UserHero`, `EloMatch`), không còn khớp tên lớp hiện tại (dù đây là metadata của Kiro spec).

#### B. Lệch giữa Tài liệu thiết kế và Code thực tế
| Nội dung trong Tài liệu | Thực tế trong Code | Mức độ |
|---|---|---|
| `tactical-design.md`: `Stake` thuộc aggregate `HouseMatch`; root quyết định cho phép đặt cược | `HouseMatch` không giữ danh sách `Stake`; [placeStakeIn](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/betting/infrastructure/persistence/typeorm/house-match.statements.ts#L30-L40) tự query bảng `stakes` và dựng `Stake` giả để gọi `match.placeStake(...)` | Trung bình |
| `tactical-design.md`: Statistics & history là query, không phải method của `HouseMatchRepository` | Tách được interface `HouseMatchQuery` nhưng [TypeOrmHouseMatchRepository](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/betting/infrastructure/persistence/typeorm/house-match.repository.ts#L16-L17) vẫn implement cả hai (và `findStatistics` JOIN thẳng bảng `heroes`); tương tự ở `TypeOrmOwnedHeroRepository` và `TypeOrmHeroRepository` | Nhẹ–Trung bình |
| `strategic-design.md`: *"The balance SQL stays in the ledger. Account has no balance method."* | [OpenBalance](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/identity/infrastructure/open-balance.ts) nằm trong `identity` chạy raw SQL `UPDATE accounts SET balance = 0`; [AccountOrmEntity](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/identity/infrastructure/persistence/typeorm/account.orm-entity.ts#L44-L45) vẫn giữ cột `balance` | Trung bình |
| `strategic-design.md`: *"Forbidden: House betting imports classes from roster or account"* | `HouseBettingModule` và `RankingModule` import `IdentityModule` và lấy trực tiếp `JwtGuard` từ `modules/identity/infrastructure/auth/jwt.guard` | Nhẹ–Trung bình |
| `tactical-design.md`: `Account` giữ confirmation, address; `login grant` credit 100 | `RegisterAccountHandler` không gửi mail xác nhận; `AuthResolver` (GraphQL) không được khai báo trong `IdentityModule` | Nhẹ |
| **Khoảng trống thiết kế:** Tài liệu chưa quy định cách ánh xạ Domain Exceptions ra HTTP/GraphQL | Application handlers tự ném `HttpException` (`403`, `404`), còn `StakeRefusedException`, `InsufficientBalanceException`, `ExceedsLevelCapException`, `SecondClaimRefusedException` bị văng thành HTTP `500` | **Cao** |

---

## 3. Bảng chấm điểm đa tiêu chí (Code + Tài liệu)

| # | Tiêu chí | Điểm | Xếp loại | Tóm tắt đánh giá |
|---|---|---:|---|---|
| 1 | **Strategic Design & Bounded Contexts** | **8.0 / 10** | Tốt | Context Map rất rõ ràng; `Combat` là Core Domain độc lập; `HouseBetting` & `Ranking` tách biệt hoàn toàn. Còn rò rỉ SQL `heroes` ở `findStatistics`, `OpenBalance` ở `identity`, và import chéo `JwtGuard`. |
| 2 | **Ubiquitous Language** | **7.5 / 10** | Khá tốt | Domain, Application, bảng DB và Events chuẩn từ vựng. Vẫn còn từ cũ ở Presentation (`/bets`, `/user-heroes`, `/elo-matches`, `match_id`, `'Place a bet'`) và thông báo lỗi (`"Skill points"`). |
| 3 | **Tactical Design (Aggregates, Entities, VOs)** | **7.0 / 10** | Khá | `CombatEngine`, `HouseMatch`, `OwnedHero` giàu nghiệp vụ và bảo vệ invariant tốt. `Gem` & `Challenge` còn mỏng; phí `levelUp` & `nextElo` còn tính ở Application; thiếu VOs cho `AccountId`, `Money`, `Elo`. |
| 4 | **Layering & Dependency Inversion** | **7.0 / 10** | Khá | `src/modules/*/domain/` sạch 100% framework. Nhưng Application còn dính `HttpException`, `@nestjs/bull`, concrete `CombatEngine`/`PasswordHasher`/`OpenBalance`, và thiếu `DomainExceptionFilter`. |
| 5 | **Concurrency & Consistency Boundaries** | **8.0 / 10** | Tốt | Bản mới đã gộp transaction cho `levelUp` (`levelUpIn`), cộng với `Ledger` conditional SQL, `placeStakeIn` / `settleIn` (`FOR UPDATE`), `open` (`GET_LOCK`). Còn thiếu `@Unique` DB ở `OwnedHero` & `Gem`, và thiếu `FOR UPDATE` trong `levelUpIn`, `Challenge`, `reveal`. |
| 6 | **CQRS & Domain Events** | **7.5 / 10** | Khá tốt | Tách Query/Read Model rõ khỏi Repository; publish event sau commit. Nhưng dùng in-memory `EventBus` chưa có Outbox pattern. |
| 7 | **Testability, Correctness & Hygiene** | **5.5 / 10** | Trung bình | `18/18` suites (`48/48` tests) pass, `nest build` pass. Nhưng `tsc --noEmit` fail 12 lỗi `fast-check`, còn 3 bug thật ở HTTP/Query (`history`, `:id`, `profile`), và legacy code chết (`src/common`, `src/master`, `src/redis`, `src/socket`) chưa dọn. |
| 8 | **Documentation Quality & Spec Alignment** | **8.0 / 10** | Tốt | Bộ `.kiro/specs/ddd-refactor/` rất sâu sắc, có phân cấp quyết định rõ ràng và được cập nhật theo code mới. Trừ 2 vết cũ sót lại trong `refactor-plan.md` (`users.balance`, `PENDING/BETTING/FIGHTING/END`), root `README.md` chưa sửa, và vài điểm lệch với code. |
| | **Tổng điểm trung bình (8 tiêu chí)** | **7.3 / 10** | **Khá tốt** | Mô hình DDD và tài liệu thiết kế có chất lượng rất tốt; điểm nghẽn hiện nằm ở Presentation exception mapping, một số race condition còn sót, 3 bug query/controller và legacy code chưa dọn. |

---

## 4. Các lỗi cụ thể & Điểm cần xử lý theo mức độ ưu tiên

### P0 — Xử lý ngay (Correctness, Security, Concurrency & Build)
1. **Sửa 3 bug thực tế ở HTTP/Query:**
   - [GetHouseMatchHistoryHandler](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/betting/application/queries/get-house-match-history/get-house-match-history.handler.ts#L19-L21): đang gọi `this.matches.findStatistics()` và bỏ qua `page`, `limit` → cần implement truy vấn lịch sử `house_matches` phân trang.
   - [HouseMatchController.getById](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/betting/presentation/http/house-match.controller.ts#L58-L64) (`GET /matches/:id`): bỏ qua `:id` và gọi `GetCurrentHouseMatchQuery()` → cần tạo `GetHouseMatchByIdQuery`.
   - [GetAccountHandler](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/identity/application/queries/get-account/get-account.handler.ts#L19-L21): trả thẳng object `Account` (lộ `passwordHash` khi serialize JSON ở `GET /auth/profile`) → cần map sang DTO không chứa `passwordHash`.
2. **Thêm `DomainExceptionFilter` ở tầng Presentation:**
   - Chuyển `StakeRefusedException`, `InsufficientBalanceException`, `MissingBalanceException`, `ExceedsLevelCapException`, `SecondClaimRefusedException`, `HouseMatchNotFoundException`, `UnknownTraitException` sang HTTP `400`/`404`/`409`/`422` thay vì để rơi thành `500 Internal Server Error`, đồng thời bỏ `HttpException` ra khỏi Application handlers.
3. **Khóa DB & Concurrency còn thiếu:**
   - Thêm `@Unique(['account_id'])` cho [OwnedHeroOrmEntity](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/ranking/infrastructure/persistence/typeorm/owned-hero.orm-entity.ts) và `@Unique(['account_id', 'type', 'level'])` cho [GemOrmEntity](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/ranking/infrastructure/persistence/typeorm/gem.orm-entity.ts) (kèm migration trong `src/migrations/`).
   - Trong [levelUpIn](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/ranking/infrastructure/persistence/typeorm/level-up.in.ts), thực hiện `SELECT ... FOR UPDATE` (hoặc conditional update `WHERE id = ? AND level = ?`) bên trong transaction để chặn trường hợp 2 request đồng thời trừ tiền 2 lần nhưng chỉ tăng 1 level; đồng thời không mutate `hero` trước khi chắc chắn persistence thành công hoặc clone/tái tạo sau khi lưu.
   - Tương tự, thêm conditional `WHERE id = ? AND phase = 'Open'` cho `reveal` và lock `FOR UPDATE` hai `OwnedHero` trong `Challenge`.
4. **Sửa lỗi `npx tsc --noEmit`:**
   - Nâng `typescript` lên `>= 5.0` hoặc hạ `fast-check` về phiên bản tương thích TypeScript `4.3.5`.

### P1 — Đồng bộ Kiến trúc & Biên giới Context
1. **Đưa `OpenBalance` vào `LedgerModule`:** Xóa logic SQL `accounts.balance` khỏi `identity/infrastructure` ([open-balance.ts](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/identity/infrastructure/open-balance.ts)) và xóa cột `balance` khỏi [AccountOrmEntity](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/identity/infrastructure/persistence/typeorm/account.orm-entity.ts).
2. **Loại bỏ SQL JOIN chéo bảng `heroes`:** Tách [TypeOrmHouseMatchRepository.findStatistics](file:///Users/cuongpm/Documents/GitHub/game-be/src/modules/betting/infrastructure/persistence/typeorm/house-match.repository.ts#L148-L199) ra khỏi `HouseMatchRepository` thành Read Model riêng không phụ thuộc bảng của `hero-catalog` (hoặc đọc qua catalog query).
3. **Hoàn thiện Dependency Inversion trong Application & Domain:**
   - Đưa `levelUpFee()` và `applyElo(...)` vào `OwnedHero` thay vì để `Math.pow(2, hero.level + 1)` và `setElo` ở Application handlers.
   - Tách port `MatchSchedulePort` thay cho `@InjectQueue('bet')` trong `OpenHouseMatchHandler`; tách `AuthGuard` hoặc shared auth boundary khỏi `identity/infrastructure`.

### P2 — Sửa Tài liệu & Dọn dẹp Repo
1. **Cập nhật các chỗ lỗi thời trong tài liệu:**
   - Sửa `users.balance` → `accounts.balance` (dòng 29) và bỏ câu `PENDING, BETTING, FIGHTING, and END` (dòng 39) trong [refactor-plan.md](file:///Users/cuongpm/Documents/GitHub/game-be/.kiro/specs/ddd-refactor/refactor-plan.md).
   - Bổ sung quy ước ánh xạ Domain Exceptions → HTTP Status vào [tactical-design.md](file:///Users/cuongpm/Documents/GitHub/game-be/.kiro/specs/ddd-refactor/tactical-design.md).
   - Cập nhật [README.md](file:///Users/cuongpm/Documents/GitHub/game-be/README.md) ở root để phản ánh đúng dự án `bet-herox` và dẫn link tới `.kiro/specs/ddd-refactor/README.md`.
2. **Dọn legacy code chết:** Xóa `src/common/`, `src/master/`, `src/redis/`, `src/socket/` (`socket-cli.json`), `src/app.controller.ts`, `src/app.service.ts` (hoặc xử lý đăng ký `AuthResolver` trong `IdentityModule` nếu còn dùng GraphQL).
3. **Bổ sung tests:** Viết thêm unit/integration tests cho `PlaceStakeHandler`, `RevealHouseMatchHandler`, `SettleHouseMatchHandler`, `OpenHouseMatchHandler`, `ChallengeHandler`, `AllocatePointsHandler`, `LevelUpGemHandler`.

# Lộ Trình Học Solution Architecture (SA) Thực Chiến Trên `game-be`

> **Mục tiêu:** Chuyển dịch từ thói quen *vibe code / viết feature cho chạy* sang tư duy **Solution & System Architect (SA)**: làm chủ ranh giới hệ thống, giao tiếp giữa các service, tính nhất quán dữ liệu, khả năng kiểm thử và vận hành production.

---

## 1. Nguyên Tắc Học (Bắt Buộc Tuân Thủ)

1. **Anti-Vibe-Code Rule:** Khi làm bài tập thiết kế, code hoặc viết test, **tự viết bản nháp bằng tay** (dù thô hoặc còn thiếu sót). Chỉ dùng AI để tra cứu cú pháp hoặc đóng vai người **review / phản biện**, tuyệt đối không nhờ AI làm hộ bài tập.
2. **Luôn nghĩ về Trade-offs (Đánh đổi):** Không có kiến trúc "tốt nhất", chỉ có kiến trúc phù hợp với ràng buộc (constraints). Mọi quyết định phải trả lời được: *Có những phương án nào? Chọn phương án này thì được gì và mất gì?*
3. **Nghĩ về Failure Modes trước Happy Case:** Người code tập trung vào lúc hệ thống chạy đúng; SA tập trung vào lúc mạng chậm, DB lock, message gửi lặp, hoặc 1.000 request bắn vào cùng lúc.
4. **Reverse-Engineer trước, lý thuyết sau:** Đọc thẳng vào cấu trúc, docs và code thật của `game-be` rồi mới đối chiếu với lý thuyết SA.

---

## 2. Nhịp Độ Chuẩn Cho Mỗi Vòng Học

Mỗi vòng học kéo dài theo 4 pha (có thể làm trong 1–2 buổi):

1. **Pha 1 — Soi Repo (tối đa 15 phút):** Chỉ đọc đúng 2–3 file trọng tâm được chỉ định để nắm luồng dữ liệu thật, không sa đà đọc toàn bộ repo.
2. **Pha 2 — Q&A (3–5 câu):** Trả lời các câu hỏi mở về *"Tại sao thiết kế như vậy?"* và *"Nếu đổi ngược lại thì sao?"*.
3. **Pha 3 — Trắc Nghiệm Tình Huống (2–3 câu):** Chọn phương án xử lý cho các tình huống thực tế và giải thích lý do.
4. **Pha 4 — Thực Hành & Review (1 bài tập tổng hợp):** Làm bài tập (Mini-ADR / Thiết kế / Coding / Debug / Test) rồi gửi để review chéo.

---

## 3. Lộ Trình Chi Tiết 5 Vòng

### Vòng 1: Domain & Service Boundaries (Ranh giới hệ thống)

* **Mục tiêu SA:** Hiểu cách chia nhỏ hệ thống dựa trên Bounded Context (DDD Strategic Design), phân biệt ranh giới giữa Monolith (`src/modules/`) và Distributed Apps (`apps/`).
* **Tài liệu & Code cần soi:**
  * `docs/record/ddd-evaluation.md`
  * `docs/domain/v1/strategic-design.md` và `docs/domain/v2/strategic-design.md`
  * Danh sách thư mục `apps/` (`account`, `catalog`, `house-betting`, `ledger`, `notification`, `roster`) và `src/modules/`
* **Trọng tâm Q&A:**
  * Tại sao `ledger` phải tách riêng khỏi `house-betting`? Nếu gộp chung một database/service thì gặp rủi ro gì khi scale hoặc audit tài chính?
  * Vì sao có sự tiến hóa từ `v1` lên `v2`? Ranh giới nào trong `v1` bị coi là coupling (ràng buộc chặt)?
  * Tiêu chí nào để quyết định một module nên nằm ở BFF/Monolith hay tách thành service riêng?
* **Bài tập thực hành (Thiết kế):**
  * Tự vẽ **Context Map** (bằng text/Mermaid) cho 6 service trong `apps/` + BFF ở `src/`, chỉ rõ service nào sở hữu dữ liệu nào (Data Ownership).
  * Viết **Mini-ADR**: Giả sử thêm tính năng *Tournament (Giải đấu)*, bạn sẽ gộp nó vào service nào hay tách service mới? Giải thích trade-off.
* **Tiêu chí đạt:** Chỉ ra được Data Ownership của từng service và giải thích được ít nhất 2 trade-offs khi tách service.

---

### Vòng 2: Integration, BFF & Contracts (Giao tiếp giữa các thành phần)

* **Mục tiêu SA:** Biết khi nào dùng **Sync (HTTP/RPC)** vs **Async (Event/Stream/Queue)**, hiểu vai trò của BFF (Backend for Frontend) và Shared Contracts.
* **Tài liệu & Code cần soi:**
  * `docs/system/distributed-v2.md`, `docs/system/bff-plan.md`, `docs/system/uml.md`
  * `libs/contracts`, `libs/public-bus`, `libs/ledger-stream`, `libs/match-stream`, `libs/service-host`
  * `apps/notification/src/public-event.consumer.ts`, `apps/notification/src/game.gateway.ts`
  * `src/modules/account-client`, `src/modules/catalog-client`, `src/modules/house-betting-client`, `src/modules/roster-client`
* **Trọng tâm Q&A:**
  * BFF trong `src/` giải quyết vấn đề gì cho client (web/mobile) mà không để client gọi thẳng vào `apps/*`?
  * Khi nào dùng `*-client` (gọi đồng bộ) và khi nào dùng `public-bus` / `*-stream` (bất đồng bộ)?
  * Vì sao `libs/contracts` phải tách riêng? Nếu 2 service tự định nghĩa DTO riêng thì chuyện gì xảy ra khi deploy độc lập?
* **Bài tập thực hành (Thiết kế + Coding nhẹ):**
  * Vẽ Sequence Diagram cho luồng: *User xem danh sách trận đấu -> Đặt cược -> Nhận thông báo kết quả*. Đánh dấu rõ đoạn nào Sync, đoạn nào Async.
  * Viết một Contract interface/schema mới trong đầu (hoặc file nháp) cho sự kiện `BetSettled` và chỉ ra backward-compatibility cần giữ nếu sau này thêm field mới.
* **Tiêu chí đạt:** Phân biệt rành mạch Sync vs Async theo Latency, Coupling và Failure isolation.

---

### Vòng 3: Data Consistency, Concurrency & Failure Modes (Tiền, Cược & Độ tin cậy)

* **Mục tiêu SA:** Xử lý bài toán kinh điển của backend game/tài chính: tránh mất tiền, tránh trừ tiền 2 lần, xử lý tranh chấp đồng thời (race condition) và lỗi mạng.
* **Tài liệu & Code cần soi:**
  * `apps/house-betting/src/outbox-publisher.ts`, `apps/house-betting/src/retry.ts` (Outbox & Retry pattern)
  * `apps/house-betting/src/etcd-clock.ts`, `apps/house-betting/src/match-clock.ts` (Distributed Clock / Deadline)
  * `apps/notification/src/kafka-inbox.ts`, `apps/notification/src/emitted-store.ts` (Inbox & Deduplication)
  * `apps/ledger/src/rewards-consumer.ts`, `apps/ledger/src/ledger-accounts.ts`
  * `libs/ledger-stream`, `libs/stake-pressure`, `libs/deadline`
* **Trọng tâm Q&A:**
  * Nếu user bấm nút "Đặt cược" 2 lần liên tiếp trong 100ms (double-click hoặc retry do mạng lag), hệ thống chống trừ tiền 2 lần bằng cách nào (Idempotency Key)?
  * Nếu `house-betting` ghi nhận cược thành công, gọi `ledger` trừ tiền thành công, nhưng mạng đứt trước khi `house-betting` nhận response thì giải quyết ra sao?
  * Khi trận đấu sắp đóng (`libs/deadline`), 500 user cùng đặt cược vào giây cuối gây tranh chấp dữ liệu/tỷ lệ (`libs/stake-pressure`), xử lý concurrency theo hướng Pessimistic Lock, Optimistic Lock hay Queue/Actor?
* **Bài tập thực hành (Debug + Coding + Test):**
  * **Debug tình huống:** Đọc một đoạn luồng trừ tiền/đặt cược trong repo và chỉ ra điểm có thể gây Race Condition hoặc Partial Failure.
  * **Coding & Test:** Viết một hàm xử lý idempotent (hoặc optimistic concurrency check) kèm **unit test** giả lập 2 request bắn song song (`Promise.all`) để chứng minh chỉ 1 request thành công hoặc kết quả không bị sai lệch.
* **Tiêu chí đạt:** Hiểu và áp dụng được Idempotency, Atomic update / Optimistic locking, và Saga / Outbox pattern ở mức khái niệm.

---

### Vòng 4: Tactical Design & Testability (Cấu trúc code bên trong Service)

* **Mục tiêu SA:** Tổ chức code bên trong một service sao cho logic nghiệp vụ (Domain) không bị phụ thuộc vào Framework (NestJS) hay Database (TypeORM/Postgres), dễ viết Unit Test và dễ bảo trì.
* **Tài liệu & Code cần soi:**
  * `docs/domain/v2/tactical-design.md`, `docs/domain/v2/ubiquitous-language.md`
  * `src/modules/identity/` và `src/modules/ranking/` (đã tách `domain/`, `application/`, `infrastructure/`, `presentation/`)
  * `src/modules/betting/` và `src/modules/combat/` (đối chiếu phần chưa tách đầy đủ)
* **Trọng tâm Q&A:**
  * Tại sao tầng `domain/` không nên import TypeORM Entity hay NestJS Decorator?
  * Sự khác nhau giữa **Domain Service**, **Application Service (Use Case)** và **Controller (Presentation)** là gì?
  * Nếu một rule nghiệp vụ (ví dụ: *tính điểm ranking* hoặc *kiểm tra điều kiện cược*) nằm lẫn trong Controller hoặc Repository, việc viết test gặp khó khăn gì?
* **Bài tập thực hành (Refactor + Unit Test):**
  * Chọn 1 đoạn logic đang nằm ở tầng `presentation` hoặc `infrastructure` (hoặc một rule đơn giản), tách nó thành Pure Domain Logic (Entity / Value Object / Domain Service).
  * Viết **Unit Test chạy thuần in-memory** (không mock DB phức tạp, không khởi động NestJS) cho logic đó.
* **Tiêu chí đạt:** Code domain chạy test trong vài mili-giây, không phụ thuộc I/O bên ngoài.

---

### Vòng 5: NFRs, Observability & Production Readiness (Vận hành thực tế)

* **Mục tiêu SA:** Đảm bảo hệ thống sống sót trên production: bảo vệ tài nguyên, đo lường sức khỏe, xử lý sự cố và deploy an toàn trên Kubernetes.
* **Tài liệu & Code cần soi:**
  * `src/rate-limit.ts`, `src/cors-origin.ts`, `src/metrics.ts`, `src/metrics.controller.ts`
  * `apps/notification/src/socket-auth.ts` (bảo mật WebSocket ở hệ thống phân tán)
  * `src/migrations/` và các file `*-tables.ts` trong `apps/` (Schema evolution & zero-downtime migration)
  * `docs/operations/k8s-hardening-plan.md`, `docs/operations/k8s-monitoring-plan.md`, `docs/operations/ops-runbook.md`
  * Thư mục `k8s/`
* **Trọng tâm Q&A:**
  * Rate limiting ở tầng app (`src/rate-limit.ts`) và ở tầng Ingress/Gateway khác nhau thế nào? Khi nào cần cả hai?
  * 4 Golden Signals trong Monitoring (Latency, Traffic, Errors, Saturation) được ánh xạ vào `game-be` như thế nào?
  * Nếu Pod của `house-betting` bị OOMKilled hoặc CrashLoopBackOff đúng giờ cao điểm trận đấu, quy trình debug theo Runbook gồm những bước nào?
* **Bài tập thực hành (Thiết kế vận hành):**
  * Đọc một kịch bản trong `ops-runbook.md` và tự viết bổ sung **1 checklist sự cố** cho tình huống: *Redis (dùng cho queue/socket) bị đầy bộ nhớ hoặc mất kết nối tạm thời*.
  * Đề xuất ít nhất 3 metric cần alert (kèm ngưỡng cảnh báo hợp lý) cho `ledger` hoặc `house-betting`.
* **Tiêu chí đạt:** Biết cách biến yêu cầu phi chức năng (bảo mật, tải cao, uptime) thành cấu hình và alert cụ thể.

---

## 4. Template Mini-ADR (Dùng Cho Mọi Bài Tập Thiết Kế)

Mỗi khi làm bài tập thiết kế, hãy trả lời theo đúng 6 mục ngắn gọn sau:

```markdown
### ADR-XXX: [Tên quyết định thiết kế]
1. **Context (Bối cảnh & Vấn đề):** Đang cần giải quyết bài toán gì? Ràng buộc là gì (tải, tiền, thời gian)?
2. **Options Considered (Các phương án):**
   - Phương án A: ...
   - Phương án B: ...
3. **Decision (Quyết định chọn):** Chọn phương án nào?
4. **Trade-offs (Đánh đổi):** Được gì? Mất gì / chấp nhận rủi ro gì?
5. **Failure Modes (Kịch bản lỗi & Cách đỡ):** Nếu thành phần X chết hoặc chậm thì hệ thống phản ứng thế nào?
6. **Verification (Cách kiểm chứng):** Test hoặc đo đạc thế nào để biết thiết kế chạy đúng?
```

---

## 5. Theo Dõi Tiến Độ

- [ ] **Vòng 1:** Domain & Service Boundaries
- [ ] **Vòng 2:** Integration, BFF & Contracts
- [ ] **Vòng 3:** Data Consistency, Concurrency & Failure Modes
- [ ] **Vòng 4:** Tactical Design & Testability
- [ ] **Vòng 5:** NFRs, Observability & Production Readiness

---

## 6. Cách Bắt Đầu Ngay

Khi sẵn sàng học bất kỳ vòng nào, chỉ cần nhắn theo mẫu:
> **"Bắt đầu Vòng 1"** (hoặc *"Vào Pha 2 của Vòng 1"*)

Hệ thống sẽ lần lượt đưa ra: **File cần soi -> Câu hỏi Q&A -> Trắc nghiệm -> Đề bài tập thực hành -> Review chi tiết bài làm của bạn.**

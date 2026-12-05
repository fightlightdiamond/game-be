# Báo cáo đo 1 triệu request/giây trên máy local

Bản ghi ngày 2026-12-05. Đo trên máy đang mở repo `game-be`. Handler chỉ trả body `1`. Đây là trần của một response rỗng trên chính máy này, không phải năng lực của API game.

## Kết luận

Máy chịu được 1 triệu request trong 1 giây khi nhiều request đi chung một vòng đọc/ghi.

- HTTP keep-alive, mỗi kết nối chỉ một request đang bay: khoảng **144.000** request/giây.
- HTTP keep-alive, 16 request gửi liền trên một kết nối rồi mới đọc (pipeline): **2,08 triệu** request/giây theo `wrk`, và **2,12 triệu** theo client Go kiểm tra từng byte. 64 request một lượt: **7,11 triệu**.
- Một request, một phản hồi, đi qua socket của macOS, kể cả bản C sát kernel: trần khoảng **120.000–250.000** request/giây. Thêm nhân không nâng trần này.
- Hai nhân trao đổi một request một phản hồi trong bộ nhớ, không qua socket: **8,05 triệu** request/giây. CPU làm được việc đó. Đường socket của hệ điều hành thì không.

## 1. Câu hỏi

Máy hiện tại có chịu được 1 triệu request trong 1 giây hay không, nếu mỗi request chỉ cần trả về `1`.

## 2. Phạm vi

Đo trên localhost. Client và server chạy cùng một máy, nên chia nhau CPU.

Mỗi response HTTP thành công là một bản tin cố định, 63 byte, body là ký tự `1`:

```text
HTTP/1.1 200 OK\r\nContent-Length: 1\r\nConnection: keep-alive\r\n\r\n1
```

Ba cách gửi được tách riêng, vì chúng đo ba việc khác nhau:

| Cách gửi | Việc máy phải làm cho mỗi request |
|---|---|
| Một lượt | Một lần ghi request, một lần đọc response, rồi mới được gửi request sau trên kết nối đó |
| Pipeline | Nhiều request HTTP hợp lệ ghi trong một lần, nhiều response `1` đọc trong một lần |
| Trong bộ nhớ | Hai luồng chờ nhau trên một cờ nguyên tử. Không có socket, không có HTTP |

Báo cáo này không đo API của bet-herox, không đo MySQL, Redis, mạng thật, TLS, hay nhiều máy.

## 3. Máy và phần mềm

| Hạng mục | Giá trị |
|---|---|
| Máy | Apple M1 Pro |
| CPU | 10 nhân: 8 nhân hiệu năng, 2 nhân tiết kiệm |
| RAM | 32 GB |
| Hệ điều hành | macOS 26.7.3 (build 25G342), arm64 |
| Go | 1.27.4 darwin/arm64, cài bằng Homebrew trong buổi đo |
| Công cụ tải | `wrk` 4.2.0 |
| File descriptor | `ulimit -n` = 1.048.575 |
| Hàng đợi accept | `kern.ipc.somaxconn` = 128 |
| Cổng tạm | 49152–65535 |
| Delayed ACK | `net.inet.tcp.delayed_ack` = 3. Đổi về 0 bị từ chối vì không có quyền |

`delayed_ack` không phải nút chặn của bài 1 triệu request. `socketpair` không dùng delayed ACK mà vẫn dừng quanh 220.000 request/giây.

## 4. Cách đo

Mọi bài HTTP đều giữ kết nối (`Connection: keep-alive`). Server lắng nghe `127.0.0.1:8080`. Body được kiểm tra là `1`.

Bốn chương trình:

1. **Go `net/http`.** `HandlerFunc` ghi `[]byte("1")`. HTTP/2 tắt. Đây là server Go thông thường.
2. **Go thuần TCP.** Một listener mỗi nhân (`SO_REUSEPORT`), response dựng sẵn, đếm request bằng `\r\n\r\n`, ghi nhiều response trong một lần `write`.
3. **C.** `read`/`write` blocking, `TCP_NODELAY`, `SO_NOSIGPIPE`, một pthread cho mỗi kết nối, QoS user-interactive. Có biến thể HTTP, biến thể 1 byte (`G` vào, `1` ra), TCP, Unix socket, và `socketpair`.
4. **Hai luồng, một cờ nguyên tử.** Client đặt cờ, server ghi `1` vào một byte dùng chung rồi hạ cờ. Client chỉ đếm khi byte đó là `1`.

`wrk` là nguồn độc lập cho HTTP. Client Go kiểm tra cả khối response khớp từng byte với bản tin 63 byte lặp lại. Số request của `wrk` nhân 63 byte khớp lượng dữ liệu `wrk` báo đã đọc.

Mã đo nằm ở `/tmp/rps-bench` trong buổi đo, không đưa vào git. Các lệnh tái hiện nằm ở mục 8.

## 5. Kết quả

### 5.1. Một request, rồi mới đến request sau

`wrk -t8 -c256 -d10s`, server Go `net/http`:

| | |
|---|---|
| Request/giây | 126.428 |
| Độ trễ trung bình | 2,67 ms |
| p50 / p99 | 1,02 ms / 22,00 ms |
| Request hoàn thành | 1.276.918 trong 10,10 giây |

Cùng server, 1024 kết nối: **144.047** request/giây. Độ trễ trung bình lên 6,13 ms.

Server Go thuần TCP, cùng kiểu một lượt, `wrk` 8 luồng và 256 kết nối: **143.750** request/giây (10 giây, 198 lần timeout; số này chỉ đếm request thành công). Client Go kiểm tra từng byte, 64 kết nối, 10 giây: **134.156** request/giây, 0 response sai.

Trong lúc `wrk` và server thuần TCP chạy, server chiếm khoảng 300% CPU, `wrk` khoảng 400% CPU. Cộng lại gần hết 8 nhân hiệu năng, mà throughput vẫn quanh 140.000.

Bản C một lượt, mỗi mức chạy 3 giây, 0 response sai:

| Kết nối | TCP + HTTP | TCP + 1 byte | Unix + HTTP | Unix + 1 byte |
|---:|---:|---:|---:|---:|
| 1 | 44.108 | 45.411 | 175.611 | 183.078 |
| 8 | 116.419 | 107.605 | 231.973 | 230.788 |
| 32 | 120.366 | 105.857 | 212.049 | 218.387 |
| 64 | 92.995 | 107.506 | 211.087 | 206.482 |
| 128 | 97.755 | 108.969 | 246.583 | 251.153 |

`socketpair` trong cùng process, payload 1 byte:

| Cặp | Request/giây |
|---:|---:|
| 1 | 221.668 |
| 2 | 217.343 |
| 4 | 192.495 |
| 8 | 219.878 |
| 16 | 224.373 |

Lúc chạy 8 cặp, process lên khoảng 689% CPU và vẫn chỉ đạt 218.677 request/giây. Mười sáu luồng đều bận, mỗi luồng khoảng 30% CPU. Thêm luồng đốt thêm nhân, không thêm request.

### 5.2. Nhiều request HTTP trên một vòng

Server là bản Go thuần TCP, response ghi theo cụm. `wrk` 8 luồng, 64 kết nối, 10 giây. Script của `wrk` loại response có status khác 200 hoặc body khác `1`. Không có dòng loại nào.

| Pipeline | Request/giây | Dữ liệu đọc | Độ trễ trung bình | p50 | p99 |
|---:|---:|---:|---:|---:|---:|
| 16 | 2.082.355 | 1,23 GB | 357 µs | 219 µs | 2,78 ms |
| 64 | 7.108.619 | 4,22 GB | 464 µs | 278 µs | — |

Đối chiếu kích thước: 21.046.496 response × 63 byte = 1,23 GB, và 71.853.824 × 63 byte = 4,22 GB. Khớp cột dữ liệu của `wrk`.

Client Go, 64 kết nối, pipeline 16, 10 giây, so từng byte với bản tin kỳ vọng: **2.115.603** request/giây, 21.157.344 request, 0 lần lệch. Lúc đó server khoảng 360% CPU, client khoảng 357% CPU.

Trước khi gộp các lần `write`, cùng pipeline 16 chỉ đạt **464.164** request/giây. Gộp ghi là thay đổi đưa mức này qua 2 triệu.

Một lượt quét sớm, pipeline 128, có lúc in ra hơn 15 triệu request/giây. Lượt đó chưa kiểm tra từng byte, nên không dùng làm kết quả.

### 5.3. Trong bộ nhớ

Hai luồng, một request một phản hồi, byte trả về phải là `1`. Chạy 3 giây: 24.163.584 request, **8.054.271** request/giây, 0 byte sai.

## 6. Đọc các con số

Một kết nối TCP một lượt làm khoảng 44.000 vòng/giây, tức khoảng 23 µs cho một cặp request/response. Unix socket một kết nối lên khoảng 180.000, tức khoảng 5,5 µs. Đó là chi phí đánh thức đầu bên kia qua kernel.

Khi tăng kết nối, tổng request không tăng theo bội số. TCP HTTP dừng quanh 120.000. Unix socket dừng quanh 250.000. Tám cặp `socketpair` dùng khoảng bảy nhân cho cùng mức 220.000 của một cặp. macOS xếp các lần gửi/nhận này chồng lên nhau: thêm nhân làm mỗi vòng đắt hơn, tổng số vòng đứng yên.

Luật Little khớp bài `wrk` một lượt. 256 kết nối chia cho độ trễ 1,45 ms ra khoảng 176.000 request/giây, cùng bậc với 144.000 đo được. Độ trễ mili-giây ở đây là thời gian xếp hàng vì máy không xử lý kịp, không phải thời gian ánh sáng trên localhost.

Pipeline đổi đơn vị tính. Với 16 request trong một lần ghi và một lần đọc, 2,1 triệu request/giây chỉ còn khoảng 131.000 vòng syscall/giây. Vòng đó nằm trong vùng máy đã làm được ở bài một lượt. Vì vậy 1 triệu request HTTP/giây đạt được, trong khi 1 triệu vòng socket/giây thì không.

Bài trong bộ nhớ bỏ vòng syscall. Hai nhân đổi một cache line đạt 8 triệu vòng/giây. Trần 1 triệu không phải trần của CPU.

Ở 2,1 triệu request HTTP/giây, response chiếm khoảng 125 MB/s. Một card 1 Gbit còn chỗ cho mức 1 triệu (khoảng 63 MB/s response, cộng request cỡ vài chục byte). Mức 7,1 triệu đã khoảng 427 MB/s chỉ riêng response, trước khi cộng request và overhead của Ethernet. Số 7,1 triệu là số của localhost.

## 7. Việc bài đo không trả lời

Một request đặt cược, trả thưởng, hay ghi trận của bet-herox không phải một lần ghi 63 byte. Request đó còn luật miền, transaction, và cơ sở dữ liệu. Trần trong báo cáo này là trần của response `1` trên máy local. Lấy 2 triệu hay 8 triệu làm năng lực của API game là đọc sai bài đo.

## 8. Tái hiện

Cài công cụ, nếu máy chưa có:

```sh
brew install go wrk
```

Server Go thông thường, body `1`:

```go
package main

import (
	"crypto/tls"
	"net/http"
)

func main() {
	s := &http.Server{
		Addr: "127.0.0.1:8080",
		Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			_, _ = w.Write([]byte("1"))
		}),
		TLSNextProto: map[string]func(*http.Server, *tls.Conn, http.Handler){},
	}
	if err := s.ListenAndServe(); err != nil {
		panic(err)
	}
}
```

Đo một lượt, 10 giây:

```sh
wrk -t8 -c256 -d10s --latency http://127.0.0.1:8080/
```

Đo pipeline 16. `wrk` gọi `response` cho từng response; in ra nếu body không phải `1`:

```lua
local depth = 16
init = function(args)
  local r = {}
  for i = 1, depth do
    r[i] = wrk.format(nil)
  end
  req = table.concat(r)
end
request = function()
  return req
end
response = function(status, headers, body)
  if status ~= 200 or body ~= "1" then
    print("bad response status=" .. tostring(status) .. " body=[" .. tostring(body) .. "]")
  end
end
```

```sh
wrk -t8 -c64 -d10s -s pipeline.lua --latency http://127.0.0.1:8080/
```

Nhân số request với 63 và so với cột dữ liệu `wrk` đọc được. Hai số khớp thì mỗi request đếm được là một response HTTP đầy đủ, không phải một gói đếm trùng.

## 9. Tóm tắt một trang

| Bài | Kết quả | Đạt 1 triệu/giây |
|---|---:|---|
| Go `net/http`, một lượt | 144.047 | Không |
| Go TCP thuần, một lượt | 143.750 | Không |
| C, TCP + HTTP, một lượt | 120.366 | Không |
| C, Unix socket, một lượt | 251.153 | Không |
| C, `socketpair`, 1 byte | 224.373 | Không |
| Go TCP thuần, pipeline 16, `wrk` | 2.082.355 | Có |
| Go TCP thuần, pipeline 16, kiểm tra từng byte | 2.115.603 | Có |
| Go TCP thuần, pipeline 64, `wrk` | 7.108.619 | Có |
| Hai luồng, bộ nhớ dùng chung | 8.054.271 | Có |

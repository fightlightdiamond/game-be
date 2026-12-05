# Một triệu request, một giờ, và việc AI không xóa được thời gian chờ

Bản ghi ngày 2026-12-05. Số đo response rỗng nằm ở [localhost-1m-rps.md](./localhost-1m-rps.md). Tài liệu này ghép bài đó, bài đọc MongoDB, và bài đặt cược của hệ thống hiện tại, rồi dùng cả ba để trả lời một kiểu ra đề: “một triệu request gọi tới domain cùng lúc”, và người ra đề cho một giờ để suy nghĩ, giải cái đề đó, kèm niềm tin rằng AI làm được mọi việc nên người thì nghỉ hết.

A là người ra đề, không được nêu tên. A tự xưng AI engineer, chuyên training, apply AI, và dự án. B là người ngồi cùng bàn. Thứ bị tháo ở đây là lập luận, vì lập luận còn nằm trên bàn sau khi cuộc cãi nhau kết thúc. Hành vi của A, tách khỏi các con số, nằm ở [nguoi-ra-de.md](./nguoi-ra-de.md) và được tóm ở mục 10.

## Kết luận

AI viết được server, viết được bài đo, viết được chính tài liệu này. AI không làm một triệu lần đặt cược xong trong một giây, và không biến một câu hỏi chưa có nội dung thành một hệ thống.

Đã đo trên chính máy này:

| Việc mỗi request phải làm | Kết quả |
|---|---|
| Trả về ký tự `1`, không đụng dữ liệu | 144.000 request/giây nếu mỗi kết nối chờ response rồi mới gửi tiếp. 2,08 triệu request/giây nếu 16 request đi chung một vòng ghi |
| Đọc một bản ghi `user` đã nằm trong RAM của MongoDB, trả JSON | 21.095 request/giây. Một triệu request mất **47,4 giây** |
| Đặt một cược thật trên bet-herox: một tài khoản, số tiền `1`, trừ qua ledger, hạn 2 giây | **65 cược/giây**. 10.000 cược mất **153 giây**, cả 10.000 đều HTTP 200. Nhân từ 153 giây đó, một triệu cược khoảng **4 giờ 15 phút** |
| Gọi một bên thứ ba mất 200 ms và phải chờ kết quả | Chưa đo. Phép tính ở mục 6. Ledger trong bài đặt cược là service nội bộ, không phải cổng thanh toán |

Từ response rỗng sang một lần đọc, tốc độ giảm khoảng bảy lần. Từ một lần đọc sang một lần đặt cược, giảm thêm khoảng ba trăm lần. Cùng một chữ “request”.

Một giờ trong chuyện này là thời gian người kia cho để suy nghĩ, giải cái đề người kia nêu. Khi việc mỗi request phải làm là đặt cược của hệ thống này, số đã có: khoảng 65 lần một giây, và chỉ khi không quá 8 request đang bay. AI không kéo 65 thành một triệu.

## 1. Máy và hệ thống đã chạy

| Hạng mục | Giá trị |
|---|---|
| Máy | Apple M1 Pro, 8 nhân hiệu năng + 2 nhân tiết kiệm, 32 GB RAM |
| Hệ điều hành | macOS 26.7.3, arm64 |
| Go | 1.27.4, dùng cho bài response rỗng và bài MongoDB |
| Tải HTTP | `wrk` 4.2.0, client Go kiểm tra từng byte, client Node 22 cho bài đặt cược |
| MongoDB | 7, trong Docker Desktop, `127.0.0.1:27017`, database `bench`, collection `user`, đúng một document |
| MySQL | 8, Docker, `127.0.0.1:33068`, user `root` |
| Redis | 7, Docker, `127.0.0.1:63791` |
| Kafka | 3.8.0, Docker, `127.0.0.1:9092` |
| Process game | catalog `:3011`, ledger `:3012`, house-betting `:3013` |

Client và server chạy cùng máy. Số HTTP một lượt vì thế đã chia CPU cho cả hai phía. MongoDB và MySQL đi qua máy ảo của Docker, nên chậm hơn khi cài thẳng trên macOS. Ba bài vẫn so được với nhau: cùng máy, cùng buổi, chỉ đổi việc request phải làm.

Bài đặt cược không đi qua BFF công khai. Nó gọi thẳng `POST /stakes` của house-betting, kèm `x-internal-token` và `x-deadline` đặt sau 2 giây, đúng hạn mà BFF đang gắn trong `placeStake`. BFF còn một giới hạn nữa, không nằm trong 153 giây: mỗi tài khoản 30 request đặt cược một phút. Một tài khoản gửi 10.000 request qua cổng công khai sẽ bị 429 rất sớm, và domain vẫn từ chối lần đặt thứ hai trên cùng trận.

## 2. Trần của việc không làm gì

Handler chỉ trả body `1`. Bản tin HTTP đầy đủ dài 63 byte.

Một request, rồi mới đến request sau:

- Go `net/http`: **144.047** request/giây ở 1024 kết nối.
- Go đọc/ghi TCP trực tiếp, `wrk`: **143.750** request/giây.
- Bản C, `TCP_NODELAY`, một thread mỗi kết nối: TCP + HTTP cao nhất **120.366**. Unix socket cao nhất **251.153**. `socketpair` cao nhất **224.373**.

Tám cặp `socketpair` chiếm khoảng 689% CPU và vẫn chỉ khoảng 219.000 vòng/giây. Thêm nhân không nâng trần. macOS xếp các lần gửi/nhận chồng lên nhau. Đây là trần của “không tính gì cả”, đo bằng C sát kernel, không phải trần của framework.

Nhiều request đi chung một vòng thì câu chuyện khác:

- Pipeline 16, `wrk`: **2.082.355** request/giây, 1,23 GB đọc về. 21.046.496 × 63 byte khớp lượng dữ liệu đó.
- Pipeline 16, client Go so từng byte: **2.115.603** request/giây, 0 response lệch.
- Pipeline 64, `wrk`: **7.108.619** request/giây. Script loại body khác `1`. Không có dòng loại.

Hai luồng trao đổi trong bộ nhớ, không qua socket, byte trả về phải là `1`: **8.054.271** vòng/giây. CPU làm được việc triệu request. Cái không làm được là một triệu vòng đánh thức kernel trong một giây.

Ba số này phải được gọi đúng tên. Trộn chúng thành “máy chịu được một triệu request” là nói dối bằng cách bỏ điều kiện.

## 3. Thêm một query, tốc độ rơi

Collection `user` có một document: `name = first`, `email = first@local`. Query là `FindOne` sắp `_id` tăng dần, tức lấy bản ghi đầu. Document đã được đọc 2.000 lần cho nóng trước khi tính giờ. Không có index phải xây lúc đo, không có mạng ra ngoài, không có ghi.

Response thật của một request:

```json
{"id":"6b140acaaaed0e416466e823","name":"first","email":"first@local"}
```

Một triệu request HTTP, mỗi request một query, 128 kết nối, 0 request lỗi:

| | |
|---|---|
| Thời gian | **47,4 giây** |
| Tốc độ | 21.095 request/giây |
| Thời gian chờ khi 128 kết nối cùng bận | khoảng 6 ms, vì 128 / 21.095 |

Thăm dò trước đó, mỗi mức 3 giây, 0 lỗi: 8 kết nối thì 7.582 request/giây, 32 thì 15.031, 64 thì 19.044, 128 thì 21.093. Tăng kết nối còn ăn được đến khoảng 128, rồi dừng. Dừng vì MongoDB và vòng qua Docker, không vì thiếu goroutine.

20.000 query nối tiếp, không qua HTTP, sau khi đã nóng: 12,14 giây, 1.647 query/giây, trung bình 607 µs. Nhân ra một triệu query nối tiếp là 10 phút 7 giây. Đây là phép nhân từ 20.000 vòng đã đo, không phải một vòng chạy đủ một triệu.

So với response rỗng một lượt (144.000/giây), query này chậm khoảng bảy lần. So với pipeline 16 (2,08 triệu/giây), chậm khoảng một trăm lần. Cùng một chữ “request”.

## 4. Đặt cược trên hệ thống hiện tại

Đây là request domain mà câu “một triệu request” đáng lẽ phải chỉ vào. Mỗi request là một lần đặt hợp lệ: tài khoản chưa cược trận này, số dư đủ, trận đang `Open`, house-betting ghi saga rồi gọi ledger trừ tiền.

### 4.1. Cách dựng

Catalog có hai hero đặt được cặp, `Hell` và `Sphinx`, `status = 1`. Tên trùng trait trong combat, nếu không `open` ném `Unknown trait`. `POST /matches/open` tạo trận `1`, phase `Open`, hai fighter id `1` và `2`.

10.000 tài khoản là id `2` đến `10001`. Tài khoản `1` đã dùng để thử một cược trước khi tính giờ, nên không nằm trong 10.000. Mỗi tài khoản được `open-if-missing` rồi `credit` đúng `1`. Cược gửi sau đó là `amount: 1`, `heroId: 1` (Hell), `matchId: 1`.

Client giữ 8 request đặt cược cùng lúc. Đó là `STAKE_CAP` trong `libs/stake-pressure`: request thứ 9 đang bay nhận `503` với `error: busy`, và cược không được ghi. Đo vượt cap sẽ ra một đống 503, không ra thời gian của một lần đặt thành công. Bài này đo 10.000 lần đặt mà hệ thống chịu nhận.

### 4.2. Nạp số dư, trước khi tính giờ cược

Lần nạp đầu, 32 request cùng lúc:

| | |
|---|---|
| Thời gian | 11,13 giây |
| HTTP 200 | 1.208 |
| HTTP 500 | 8.792 |
| p50 / p99 | 30 ms / 84 ms |

Ledger log là `Deadlock found when trying to get lock`. 32 tài khoản khác nhau, mỗi tài khoản một khóa riêng, vẫn deadlock trong MySQL. Hạ còn 4 request cùng lúc và thử lại mỗi tài khoản tối đa 8 lần thì 10.000 tài khoản nạp xong, toàn HTTP 200, trong **39,49 giây** (p50 10 ms, p99 107 ms). 39 giây này là chuẩn bị số dư. Không cộng vào thời gian đặt cược.

### 4.3. 10.000 lần đặt

| | |
|---|---|
| Request | 10.000 |
| HTTP 200 | 10.000 |
| Lỗi | 0 |
| Thời gian | **153,08 giây** |
| Tốc độ | 65 cược/giây |
| p50 / p90 / p99 | 118 ms / 186 ms / 224 ms |
| Chậm nhất | 279 ms |

Hạn 2 giây không bị chạm. Response thành công có dạng đã thấy ở cược thử của tài khoản `1`:

```json
{"accountId":1,"amount":1,"heroId":1,"matchId":1,"id":0,"traceId":"trace-mxafulxg-lfhu6x51"}
```

Một triệu cược ở đúng tốc độ này là 1.000.000 / 10.000 × 153,08 giây = 15.308 giây, khoảng **4 giờ 15 phút**. Đó là phép nhân từ 10.000 request đã chạy hết, không phải một vòng chạy đủ một triệu. Phép nhân còn giả định trận vẫn `Open` suốt thời gian đó và MySQL không chậm thêm khi saga đã dài. Trận nhà trong thiết kế chỉ mở cửa đặt khoảng 2 phút, rồi reveal, rồi settle ở phút thứ 5. 153 giây đã gần hết cửa 2 phút đó cho 10.000 người. Một triệu người không đi qua cửa ấy bằng cách gọi đồng bộ.

### 4.4. Ba bậc, cùng 10.000 request

| Việc | Thời gian cho 10.000 request | Một triệu request ở cùng tốc độ |
|---|---:|---:|
| Trả về `1`, một lượt | khoảng 0,07 giây | khoảng 7 giây |
| Đọc một user | khoảng 0,5 giây | 47,4 giây, đã chạy đủ một triệu |
| Đặt một cược | 153 giây, đã chạy đủ 10.000 | khoảng 4 giờ 15 phút, phép nhân |

Người nghe “một triệu request” mà không hỏi request làm gì có thể đang hình dung ô thứ nhất. Hệ thống này, khi request là đặt cược, nằm ở ô thứ ba.

## 5. Vì sao phức tạp làm rơi số request

Mỗi request giữ một chỗ trong lúc chờ: một kết nối, một luồng, một slot trong pool. Số request hoàn thành trong một giây xấp xỉ số chỗ đang chờ chia cho thời gian một chỗ phải chờ.

Response rỗng một lượt chờ khoảng một mili-giây khi hệ thống đã bão hòa, ra khoảng 144.000/giây. Query MongoDB chờ khoảng 6 ms ở 128 kết nối, ra 21.095/giây. Một cược chờ khoảng 118 ms và hệ thống chỉ cho 8 chỗ, ra 65/giây. 8 / 0,118 ≈ 68, cùng bậc với 65 vừa đo.

Luật này không cộng theo số dòng code. Nó cộng theo những lần phải chờ một thành phần khác, và theo số chỗ được phép chờ:

- Đọc cache trong process thì gần với bài bộ nhớ, hàng triệu vòng/giây là chuyện CPU làm được.
- Đọc database thì rơi xuống bài MongoDB, dù câu query chỉ là “lấy dòng đầu”.
- Đặt cược thì ghi saga, khóa, và một request sang ledger. 65/giây là số của bước đó, trên máy này, với cap 8.
- Bên thứ ba trên chính đường request đang chờ nằm dưới 65, không nằm trên. Ledger đã là một hop nội bộ. Cổng thanh toán bên ngoài còn thêm độ trễ và hợp đồng giới hạn của họ.

## 6. Bên thứ ba, phép tính chưa đo

Chưa có bài đo gọi ra ngoài. Con số dưới đây là phép tính để thấy bậc độ lớn, không phải kết quả `wrk`. Bài đặt cược không thay thế mục này: ledger chạy trên cùng máy.

Một cuộc gọi mất 200 ms. Một kết nối xử lý xong cuộc gọi đó rồi mới nhận việc khác thì làm 5 request/giây. Một triệu request/giây kiểu đồng bộ cần 1.000.000 / 5 = 200.000 cuộc gọi đang bay cùng lúc. Đó là 200.000 kết nối, 200.000 timeout có thể xảy ra, và một bên nhận phải sống được ở mức đó. Cổng thanh toán, ngân hàng, nhà cung cấp game không bán hợp đồng kiểu ấy cho một request đặt cược.

Đổi độ trễ thì đổi bậc:

| Thời gian một cuộc gọi bên ngoài | Request/giây trên một kết nối | Số cuộc gọi đang bay để đạt 1 triệu/giây |
|---:|---:|---:|
| 10 ms | 100 | 10.000 |
| 50 ms | 20 | 50.000 |
| 200 ms | 5 | 200.000 |
| 1 giây | 1 | 1.000.000 |

AI sinh code gọi HTTP sang bên đó trong vài giây. AI không hạ 200 ms của họ xuống 200 µs, và không ký được hợp đồng 200.000 kết nối đồng thời. Người viết tích hợp nghỉ việc thì không còn ai biết timeout nào được phép trừ tiền hai lần.

## 7. “Một triệu request vào domain cùng lúc” không phải một bài toán cho đến khi nói request làm gì

Cùng bốn chữ “một triệu request”, buổi đo đã ra bốn bài khác nhau:

| Cách hiểu | Việc phải làm | Bài này kết thúc ở đâu |
|---|---|---|
| 1 triệu response `1` / giây, nhiều request một vòng ghi | Không đụng domain | Làm được trên máy này: 2,08 triệu/giây |
| 1 triệu vòng socket / giây, hết vòng này mới sang vòng sau | Không đụng domain | Không làm được. Trần 120.000–250.000 |
| 1 triệu lần đọc một user và trả record | Một query | 47,4 giây, 21.095/giây |
| 1 triệu lần đặt cược của hệ thống này | Saga, ledger, một lần mỗi tài khoản, tối đa 8 đang bay | Khoảng 4 giờ 15 phút, nhân từ 153 giây cho 10.000 lần. Cửa đặt của một trận chỉ khoảng 2 phút |

“Cùng lúc” còn nhập nhằng thêm một bậc. Một triệu request đến trong cùng một giây là lưu lượng. Một triệu request đang mở trong cùng một tích tắc là một triệu kết nối. Bài socket cho thấy riêng việc hoàn thành một triệu vòng chờ nhau trong một giây đã thất bại khi response chỉ có một byte. Domain còn chậm hơn hàng nghìn lần so với vòng đó.

Domain của bet-herox không phải hàm trả về `1`. Đặt cược còn cửa sổ thời gian, một lần đặt trên một trận, trừ tiền một lần, và trả `amount × 2` khi thắng. Những thứ đó là lý do có người, có transaction, có bản ghi. Nhét tất cả vào một handler đồng bộ rồi đòi một triệu lần cùng lúc là bỏ cái làm nên domain, chỉ giữ cái nhãn. Bài đo mục 4 là cái nhãn đó khi được điền bằng code đang chạy: 65 lần một giây.

Hướng xử lý khi đã rõ request làm gì: nhận vào thì trả lời ngay, phần nặng xếp hàng, giới hạn số việc đang bay, xử lý đúng một lần, không gọi bên thứ ba trên request mà người chơi đang chờ, và nói trước mức nào thì từ chối. Hệ thống này đã có một phần của hướng đó: cap 8, hạn 2 giây, một cược mỗi tài khoản.

Một giờ là thời gian người kia cho để suy nghĩ, giải cái đề người kia nêu ra. Lời tại bàn là của A, người ra đề, và B, người ngồi cùng.

A: Xử lý thế nào khi một triệu request gọi tới domain cùng lúc. Cho một giờ suy nghĩ để giải.

B: Một giờ này là để suy nghĩ giải quyết bài toán đó. Nếu giải đơn giản như dùng Go vừa rồi, miễn là đạt được một triệu request cùng lúc, thì quá là đơn giản, nói được ngay, chẳng cần tới một giờ. Nhưng một hệ thống lớn phức tạp thực sự thì cả một hội đồng cần bàn bạc cân nhắc từng tí. Làm được một triệu request là một chuyện, còn liên quan tới chi phí, công sức, làm sao bảo vệ được business domain. Vậy mới cần hỏi để lấy thêm thông tin.

A: Đừng nghĩ tôi ngu. AI giải được mọi việc. Tương lai mọi người nghỉ việc vì AI. Tôi gặp nhiều người như ông rồi, tôi không thèm chấp.

A không đưa thêm thông tin. Không ai nói A ngu. A tự đưa chữ đó vào.

## 8. AI làm được gì trong buổi này, và không làm được gì

AI được dùng để cài Go, viết server trả về `1`, viết bản C, chạy `wrk`, kéo MongoDB, dựng MySQL, Redis, Kafka, mở catalog, ledger, house-betting, nạp 10.000 số dư, gửi 10.000 cược, và viết báo cáo. Việc đó mất ít thời gian gõ hơn một người làm tay.

Sau khi code đã chạy, đồng hồ vẫn chỉ:

- 47,4 giây cho một triệu lần đọc một document.
- 153 giây cho 10.000 lần đặt cược, 0 lỗi, cap 8.
- khoảng 220.000 vòng/giây cho `socketpair` dù bảy nhân đang bận.
- 8.792 lần nạp số dư trả 500 vì deadlock, trước khi hạ độ song song.

AI không đo giúp bằng cách tưởng tượng ra số đẹp hơn. Lần quét sớm có lúc in hơn 15 triệu request/giây nhưng chưa kiểm tra từng byte, nên số đó bị loại. Số được giữ là số mà body đúng là `1`, JSON đúng là user `first`, hoặc HTTP 200 của `POST /stakes`. Một người bảo AI “cứ giải quyết đi” mà không kiểm hàng trả về sẽ nhận đúng loại số bị loại đó, rồi mang đi ra quyết định.

“AI giải quyết được mọi việc, mọi người nghỉ hết” vỡ ở chỗ việc không nằm trong file nguồn. Việc nằm ở chỗ nào được phép chờ, chỗ nào được phép mất, chỗ nào trừ tiền một lần, và bên thứ ba chịu tải bao nhiêu. Những câu đó không được sinh ra từ một model. Chúng được trả lời bởi người chịu trách nhiệm khi câu trả lời sai. Cho mọi người nghỉ là xóa người trả lời, không xóa 118 ms của một lần đặt, và không xóa deadlock lúc nạp 10.000 số dư.

AI còn làm cho kiểu ra đề này dễ ngụy trang hơn. Model viết một lúc cũng ra một bài kiến trúc có hàng đợi, có autoscaling, có chữ “eventual consistency”, và một sơ đồ rất thẳng. Bài đó trông như một giải pháp. Nó không đụng đến 153 giây vừa đo, vì nó không hề chạy. Người không biết hỏi “request này chờ ai?” sẽ nhận bài đó như một thiết kế. Người biết hỏi thì bị bảo là đang coi thường người ra đề.

## 9. Câu trả lời ngắn cho đề một giờ

Nếu đề là “một triệu người đặt cược cùng lúc”, câu trả lời không phải “tối ưu Go cho tới khi một triệu request chạy xong trong giây đó”. Câu trả lời là đổi hình dạng của request, và lấy 65 cược/giây làm điểm xuất phát đã đo, không lấy 2 triệu của bài trả về `1`:

1. Request người dùng chờ chỉ làm việc rẻ và có giới hạn: kiểm tra đã đăng nhập, kiểm tra cửa còn mở, ghi nhận ý định, trả về đã nhận.
2. Phần domain nặng và mọi cuộc gọi bên thứ ba chạy sau đó, theo sức chứa đã biết. Sức chứa đã biết của đường đặt hiện tại là 8 request đang bay và khoảng 65 cược thành công mỗi giây trên máy này.
3. Mỗi ý định có khóa chống làm hai lần. Một triệu request giống hệt nhau không được thành một triệu lần trả thưởng. Luật một cược mỗi tài khoản mỗi trận đã làm việc đó trong bài đo.
4. Quá sức thì từ chối hoặc xếp hàng có thời hạn. Cap 8 đang từ chối bằng `busy`. Im lặng cho tới khi sập không phải là năng lực chịu tải.
5. Con số chịu được lấy từ đo cái request thật. 21.095 lần đọc một user không phải số của đặt cược. 2,08 triệu response `1` không phải số của đặt cược. Một bài AI viết ra mà không chạy cũng không phải.

Không có bước nào trong năm bước đó đòi mọi người nghỉ. Năm bước đó đòi người hiểu domain còn ngồi đó để nói bước 1 được phép làm những gì, và để nhìn 8.792 lỗi deadlock thay vì bảo model rằng nạp số dư đã xong.

## 10. Người ra đề

Bản đủ nằm ở [nguoi-ra-de.md](./nguoi-ra-de.md). Mục này chỉ giữ phần cần để đọc liền với các con số.

Chuyện xảy ra lúc nhậu. A mang danh AI engineer, việc A kể là training, apply AI, và dự án. B ngồi cùng bàn. Một giờ là thời gian A cho B để suy nghĩ, giải cái đề A nêu ra.

A: Xử lý thế nào khi một triệu request gọi tới domain cùng lúc. Cho một giờ suy nghĩ để giải.

B: Một giờ này là để suy nghĩ giải quyết bài toán đó. Nếu giải đơn giản như dùng Go vừa rồi, miễn là đạt được một triệu request cùng lúc, thì quá là đơn giản, nói được ngay, chẳng cần tới một giờ. Nhưng một hệ thống lớn phức tạp thực sự thì cả một hội đồng cần bàn bạc cân nhắc từng tí. Làm được một triệu request là một chuyện, còn liên quan tới chi phí, công sức, làm sao bảo vệ được business domain. Vậy mới cần hỏi để lấy thêm thông tin.

A: Đừng nghĩ tôi ngu. AI giải được mọi việc. Tương lai mọi người nghỉ việc vì AI. Tôi gặp nhiều người như ông rồi, tôi không thèm chấp.

Ép bí sống khi B nhận bài và nói một hướng chung chung, hoặc im. B không đi hai lối đó. Bài Go thì nói được ngay, chẳng cần tới một giờ. Hệ thống lớn thì cả hội đồng phải bàn chi phí, công sức, và cách bảo vệ business domain, nên B hỏi thêm thông tin. Cùn là bước sau câu đó: A không đưa thêm thông tin, nói đừng nghĩ tôi ngu, kéo AI và chuyện mọi người nghỉ việc vào, rồi bảo đã gặp nhiều người như B, không thèm chấp.

Câu của B nhằm vào đề. Câu của A nhằm vào chính A. Không ai nói A ngu. A tự đưa chữ đó vào.

Danh nghề giải thích kiểu mù. Training và apply đang được chấm bằng bài viết trôi và demo. Model viết một lúc cũng ra một bài kiến trúc trông như một giải pháp, và trong phòng không có đồng hồ. Từ đó A tin AI làm được mọi việc, và người khác chỉ đang sản xuất thứ model viết thay được. “Một triệu request” là con số để lấy uy. Người đã từng đụng cap 8, hạn 2 giây, hoặc một deadlock sẽ hỏi request làm gì trước khi giao bài. A không hỏi.

Ba dòng đã đo là chỗ A từ chối đứng vào:

| Request | Kết quả |
|---|---|
| Trả về `1` | 144.000/giây, hoặc 2,08 triệu/giây nếu gửi gộp |
| Đọc một user | 21.095/giây. Một triệu lần mất 47,4 giây |
| Đặt một cược | 65/giây. 10.000 lần mất 153 giây |

Dòng đầu là bài Go mà B nói quá đơn giản, nói được ngay. Dòng cuối là đặt cược đang chạy. Nạp số dư còn một fact model không thấy: 32 request cùng lúc, 8.792 lần HTTP 500 vì deadlock. Code trông xong không có nghĩa nạp đã xong.

A hành xử như giám khảo, không như người phải đưa dự án qua một ràng buộc. Giám khảo không cần đề đúng, chỉ cần người kia làm bài. Khi B hỏi thêm thông tin, A cấm nghi ngờ thay vì đưa thông tin. Có thể A vẫn giỏi soạn dữ liệu, chỉnh buổi training, hoặc viết prompt. Vụ này không đụng việc đó. Vụ này chỉ cho thấy danh đang đứng thay cho một mô hình vận hành, và khi danh bị chạm thì danh được bảo vệ.

## 11. Việc tài liệu này không chứng minh

Máy này không phải cụm production. MongoDB, MySQL, Redis và Kafka đều nằm trong Docker Desktop. Bài đặt cược không đi qua BFF, không qua JWT, và không chịu rate limit 30 request/phút của cổng công khai. Chưa đo một cuộc gọi ra cổng thanh toán bên ngoài. Một triệu cược là phép nhân từ 10.000, không phải một vòng chạy đủ một triệu.

Những giới hạn đó không kéo 65 cược/giây lên một triệu. Bài dễ nhất, trả về một byte, đã không hoàn thành một triệu vòng socket trong một giây. Bài domain đang chạy, đặt cược và trừ tiền nội bộ, làm 10.000 lần trong 153 giây.

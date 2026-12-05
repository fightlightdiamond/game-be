# Người ra đề một triệu request

Bản ghi ngày 2026-12-05. A là người ra đề, không được nêu tên. B là người ngồi cùng bàn. Không có buổi nói chuyện được ghi âm, không có sản phẩm A đã đưa lên production trong hồ sơ này. Những gì dưới đây bám vào hành vi được thuật lại trong vụ ra đề, và vào số đã đo ở [mot-trieu-request.md](./mot-trieu-request.md). Không kết luận A kém toàn bộ nghề AI. Kết luận dừng ở vụ này.

## 1. Lời tại bàn

A tự xưng AI engineer, chuyên training, apply AI, và dự án. B ngồi cùng bàn. Đang nhậu. Không có tài liệu, không có hệ thống đang chạy. Một giờ là thời gian A cho B để suy nghĩ, giải cái đề A nêu ra.

A: Xử lý thế nào khi một triệu request gọi tới domain cùng lúc. Cho một giờ suy nghĩ để giải.

B: Một giờ này là để suy nghĩ giải quyết bài toán đó. Nếu giải đơn giản như dùng Go vừa rồi, miễn là đạt được một triệu request cùng lúc, thì quá là đơn giản, nói được ngay, chẳng cần tới một giờ. Nhưng một hệ thống lớn phức tạp thực sự thì cả một hội đồng cần bàn bạc cân nhắc từng tí. Làm được một triệu request là một chuyện, còn liên quan tới chi phí, công sức, làm sao bảo vệ được business domain. Vậy mới cần hỏi để lấy thêm thông tin.

A: Đừng nghĩ tôi ngu. AI giải được mọi việc. Tương lai mọi người nghỉ việc vì AI. Tôi gặp nhiều người như ông rồi, tôi không thèm chấp.

A không đưa thêm thông tin về cái đề A vừa nêu.

## 2. Ép bí, rồi cùn khi bị phản

Ở bàn nhậu, một đề kỹ thuật không cần đúng. Nó cần người kia nghẹn. “Một triệu”, “domain”, “một giờ”, kèm danh AI engineer, là bộ đó. B có hai lối xấu trước mặt bàn: nhận bài và nói một hướng chung chung, rồi bị bảo nông, hoặc im. Cả hai lối đều để A thắng mà không phải có một mô hình vận hành.

Lời B nhằm vào cái giờ A vừa cho. Giờ đó là để suy nghĩ, giải cái đề A nêu. Bài giải đơn giản như dùng Go, miễn là đạt một triệu request cùng lúc, thì nói được ngay, chẳng cần tới một giờ. Hệ thống lớn phức tạp thực sự thì cả một hội đồng phải bàn từng tí, vì làm được một triệu request còn dính chi phí, công sức, và cách bảo vệ business domain. B hỏi thêm vì thiếu thông tin đó. A không đưa. A nói đừng nghĩ tôi ngu, bảo AI giải được mọi việc, mọi người sẽ nghỉ vì AI, rồi bảo đã gặp nhiều người như thế, không thèm chấp.

Cùn bắt đầu khi B đã nói xong mà A không đưa thêm thông tin. “Đừng nghĩ tôi ngu” giữ mặt. “AI làm được, mọi người sẽ nghỉ” kéo uy danh lại. “Tôi gặp nhiều người như ông rồi, tôi không thèm chấp” rời bàn: biến B thành một loại người quen, loại không đáng trả lời. Cả ba câu không thêm một fact về tải. Cùn giữ mặt. Nó không giữ lập luận.

## 3. Câu hỏi bị nghe thành lời xúc phạm

Câu của B nhằm vào đề. Câu của A nhằm vào chính A. Không ai nói A ngu. A tự đưa chữ “ngu” vào. Chỗ thiếu thông tin của đề đã dính vào mặt A từ trước, và câu hỏi thêm chỉ chạm vào chỗ đó.

Người đang làm việc thì câu hỏi lại cho thêm dữ liệu. Người đang đứng trên danh thì câu hỏi lại hạ họ xuống cùng hàng với người phải làm bài. B hỏi thêm vì hệ thống lớn còn chi phí, công sức, và cách bảo vệ business domain. A đáp bằng “đừng nghĩ tôi ngu”, vì nội dung đề thì A không đưa thêm.

## 4. Danh AI tạo ra đúng kiểu mù này

Training và apply, theo cách đang được chấm ở nhiều nơi, được tính bằng bài viết trôi, buổi demo, và cảm giác model ra chữ rất nhanh. Model viết một lúc cũng ra một bài kiến trúc: hàng đợi, chữ scale, sơ đồ thẳng. Bài đó giống một giải pháp. Trong phòng không có đồng hồ nào để bảo nó sai.

Từ chỗ đó ra hai câu đi cùng nhau. AI làm được mọi việc, vì sản phẩm A nhìn thấy là văn bản, và văn bản thì model viết được. Mọi người nên nghỉ, vì phần việc A nhìn thấy ở người khác cũng chỉ là sản xuất văn bản. Phần A không nhìn thấy là người phải nói request này được trừ tiền mấy lần, và người phải chịu khi câu đó sai.

“Một triệu request” trong miệng A là một con số để lấy uy, không phải một tải đã từng đo. Người đã từng chịu một cap, một deadlock, một hạn 2 giây sẽ hỏi trước: request làm gì, đến trong một giây hay đang mở cùng lúc, được phép từ chối không. A không hỏi. A giao bài.

## 5. Số đã đo nằm đúng vào chỗ A từ chối nhìn

Cùng máy, cùng chữ “request”, ba việc khác nhau. Nguồn số là [mot-trieu-request.md](./mot-trieu-request.md).

| Request thật sự làm gì | Kết quả |
|---|---|
| Trả về `1` | 144.000/giây nếu chờ từng vòng. 2,08 triệu/giây nếu gửi gộp 16 request |
| Đọc một user | 21.095/giây. Một triệu lần mất 47,4 giây |
| Đặt một cược của hệ thống này | 65/giây, tối đa 8 request đang bay. 10.000 lần mất 153 giây. Nhân từ 153 giây đó, một triệu lần khoảng 4 giờ 15 phút |

B nói bài Go thì quá đơn giản, nói được ngay. Bài đo trả về `1` nằm ở dòng đầu: khoảng 144.000 vòng một giây nếu chờ từng vòng, 2,08 triệu nếu gửi gộp. Đặt cược thật thì 65 vòng một giây. 144.000 / 65 là khoảng 2.200 lần. 2,08 triệu / 65 là khoảng 32.000 lần. A không nói request trong đề làm việc nào.

Nạp 10.000 số dư còn một fact A không có chỗ để chứa. 32 request cùng lúc, MySQL deadlock, 8.792 lần HTTP 500. Model không thấy dòng log đó. Người bảo AI giải quyết hết sẽ khai rằng nạp số dư đã xong, vì đoạn code trông đã xong.

## 6. Vị thế A đang giữ

A không hành xử như người được thuê để đưa một dự án qua một ràng buộc. A hành xử như giám khảo. Giám khảo không cần đề đúng. Giám khảo cần người kia phải làm bài. “Mọi người nghỉ việc” là câu của người đã tự đặt mình sang phía còn lại của nghề, phía bên này là đồ cũ.

Khi B hỏi thêm thông tin, còn hai lối: đưa thông tin, hoặc cấm B được phép nghi ngờ. A chọn lối thứ hai. Người tự tin vào tay nghề chỉ vào tải, vào giới hạn, vào thứ đã từng gãy. Người tự tin vào danh thì chỉ vào danh.

Một khả năng vẫn mở. A có thể giỏi một việc khác: chuẩn bị dữ liệu, chỉnh buổi training, viết prompt cho ra bài đẹp. Vụ này không đụng đến việc đó. Vụ này chỉ cho thấy danh “AI engineer” đang được dùng thay cho một mô hình vận hành mà A không có. Khi danh bị chạm, A bảo vệ danh thay vì xây mô hình.

## 7. Việc trang này không nói

Không có chẩn đoán. Không có kết luận về toàn bộ sự nghiệp của A. Không có bằng chứng A chưa từng train một model hay chưa từng đưa một dự án nhỏ qua demo. Bằng chứng chỉ đủ cho một việc: trong vụ một triệu request, danh nghề đứng thay cho đề, và khi B hỏi thêm thông tin, A bảo vệ danh.

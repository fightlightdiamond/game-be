# Người ra đề một triệu request

Bản ghi ngày 2026-12-05. Người này không được nêu tên. Không có buổi nói chuyện được ghi âm, không có sản phẩm họ đã đưa lên production trong hồ sơ này. Những gì dưới đây bám vào hành vi được thuật lại trong vụ ra đề, và vào số đã đo ở [mot-trieu-request.md](./mot-trieu-request.md). Không kết luận họ kém toàn bộ nghề AI. Kết luận dừng ở vụ này.

Họ tự xưng là AI engineer, chuyên training, apply AI, và dự án. Chuyện xảy ra lúc nhậu, không phải trong một buổi làm việc. Họ ra đề “một triệu request vào domain cùng lúc, nghĩ trong một giờ” để ép bí người ngồi cùng bàn. Người đó hỏi lại bài thật. Họ không điền được, rồi cùn: “đừng nghĩ tôi ngu”. Họ còn nói AI giải được mọi việc, và mọi người nên nghỉ.

## 1. Việc đã xảy ra

1. Đang nhậu. Đề được ném ra giữa bàn, không kèm tài liệu, không kèm hệ thống đang chạy.
2. Ra đề một triệu request vào domain, hạn một giờ, nhằm ép người ngồi cùng phải chịu bài.
3. Không nói request đó chờ ai, ghi gì, được phép hỏng thế nào.
4. Bị hỏi lại bài thật thì không điền được chỗ trống.
5. Không nhận đề trống. Cùn bằng câu “đừng nghĩ tôi ngu”.
6. Khẳng định AI làm được mọi việc, người còn lại nên nghỉ.

Sáu việc đó là toàn bộ chứng cứ về người này trong vụ này. Không cần thêm chuyện họ là người thế nào ở ngoài bàn nhậu.

## 2. Ép bí, rồi cùn khi bị phản

Ở bàn nhậu, một đề kỹ thuật không cần đúng. Nó cần người kia nghẹn. “Một triệu”, “domain”, “một giờ”, kèm danh AI engineer, là bộ đó. Người bị ép có hai lối xấu trước mặt bàn: nhận bài và nói một hướng chung chung, rồi bị bảo nông, hoặc im. Cả hai lối đều để người ra đề thắng mà không phải có một mô hình vận hành.

Lối bị chặn là hỏi lại. Hỏi “request làm gì” lấy mất thế ép, vì thế ép sống nhờ đề mơ hồ. Đề càng trống thì càng khó phản, cho đến khi có người chịu nhìn vào chỗ trống. Chỗ trống vừa bị nhìn, nước ép bí hết đường.

Cùn là bước sau khi hết đường. Không sửa đề, không đưa thêm một ràng buộc, không nhận là câu hỏi chưa thành bài. Chuyển cuộc nói sang tư cách của người hỏi. “Đừng nghĩ tôi ngu” không thêm một fact về tải. Nó cấm bàn tiếp tục cái mạch vừa làm đề đổ. Trên bàn nhậu, nhận “đề của tôi trống” nặng hơn nhận một con số, vì cả bàn đang nghe. Cùn giữ mặt. Nó không giữ lập luận.

## 3. Câu hỏi bị nghe thành lời xúc phạm

Câu hỏi nhằm vào đề. Câu trả lời nhằm vào chính họ. Không ai nói họ ngu. Họ tự đưa chữ “ngu” vào. Chỗ trống của đề đã dính vào mặt họ từ trước, và câu hỏi làm rõ chỉ chạm vào chỗ đó.

Người đang làm việc thì câu hỏi lại cho thêm dữ liệu. Người đang đứng trên danh thì câu hỏi lại hạ họ xuống cùng hàng với người phải làm bài. “Một giờ” giữ họ ở ghế ra đề. Hỏi “bài thật là gì” lật ghế đó. “Đừng nghĩ tôi ngu” giật ghế lại, vì nội dung đề thì họ không có để mà đưa.

## 4. Danh AI tạo ra đúng kiểu mù này

Training và apply, theo cách đang được chấm ở nhiều nơi, được tính bằng bài viết trôi, buổi demo, và cảm giác model ra chữ rất nhanh. Một giờ với model đủ để có một bài kiến trúc: hàng đợi, chữ scale, sơ đồ thẳng. Bài đó giống một giải pháp. Trong phòng không có đồng hồ nào để bảo nó sai.

Từ chỗ đó ra hai câu đi cùng nhau. AI làm được mọi việc, vì sản phẩm họ nhìn thấy là văn bản, và văn bản thì model viết được. Mọi người nên nghỉ, vì phần việc họ nhìn thấy ở người khác cũng chỉ là sản xuất văn bản. Phần họ không nhìn thấy là người phải nói request này được trừ tiền mấy lần, và người phải chịu khi câu đó sai.

“Một triệu request” trong miệng họ là một con số để lấy uy, không phải một tải đã từng đo. Người đã từng chịu một cap, một deadlock, một hạn 2 giây sẽ hỏi trước: request làm gì, đến trong một giây hay đang mở cùng lúc, được phép từ chối không. Họ không hỏi. Họ giao bài.

## 5. Số đã đo nằm đúng vào chỗ họ từ chối nhìn

Cùng máy, cùng chữ “request”, ba việc khác nhau. Nguồn số là [mot-trieu-request.md](./mot-trieu-request.md).

| Request thật sự làm gì | Kết quả |
|---|---|
| Trả về `1` | 144.000/giây nếu chờ từng vòng. 2,08 triệu/giây nếu gửi gộp 16 request |
| Đọc một user | 21.000/giây. Một triệu lần mất 47,4 giây |
| Đặt một cược của hệ thống này | 65/giây, tối đa 8 request đang bay. 10.000 lần mất 153 giây. Một triệu lần, nếu tốc độ giữ được, khoảng 4 giờ 15 phút |

Người apply AI bằng cách đọc bài model viết sẽ lấy dòng đầu làm “năng lực hệ thống”. Dòng cuối mới là domain đang chạy. Khoảng cách giữa hai dòng là hàng nghìn lần. Hỏi “bài thật là gì” là hỏi đang đứng ở dòng nào. Họ không trả lời được, vì trả lời xong thì con số một triệu và cái hạn một giờ đều đổ.

Nạp 10.000 số dư còn một fact họ không có chỗ để chứa. 32 request cùng lúc, MySQL deadlock, 8.792 lần HTTP 500. Model không thấy dòng log đó. Người bảo AI giải quyết hết sẽ khai rằng nạp số dư đã xong, vì đoạn code trông đã xong.

## 6. Vị thế họ đang giữ

Họ không hành xử như người được thuê để đưa một dự án qua một ràng buộc. Họ hành xử như giám khảo. Giám khảo không cần đề đúng. Giám khảo cần người kia phải làm bài. “Mọi người nghỉ việc” là câu của người đã tự đặt mình sang phía còn lại của nghề, phía bên này là đồ cũ.

Khi giám khảo bị hỏi đề, và đề trống, còn hai lối: điền đề, hoặc cấm người kia được phép nghi ngờ. Họ chọn lối thứ hai. Người tự tin vào tay nghề chỉ vào tải, vào giới hạn, vào thứ đã từng gãy. Người tự tin vào danh thì chỉ vào danh.

Một khả năng vẫn mở. Họ có thể giỏi một việc khác: chuẩn bị dữ liệu, chỉnh buổi training, viết prompt cho ra bài đẹp. Vụ này không đụng đến việc đó. Vụ này chỉ cho thấy danh “AI engineer” đang được dùng thay cho một mô hình vận hành mà họ không có. Khi danh bị chạm, họ bảo vệ danh thay vì xây mô hình.

## 7. Việc trang này không nói

Không có chẩn đoán. Không có kết luận về toàn bộ sự nghiệp của họ. Không có bằng chứng họ chưa từng train một model hay chưa từng đưa một dự án nhỏ qua demo. Bằng chứng chỉ đủ cho một việc: trong vụ một triệu request, danh nghề đứng thay cho đề, và khi đề bị đòi, họ bảo vệ danh.

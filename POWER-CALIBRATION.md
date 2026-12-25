# Hiệu chỉnh lực và quãng chạy — physicsVersion 2

## Thay đổi

- Quy đổi vận tốc và ma sát theo mét, giây; mặt bàn 2.84 × 1.42 m.
- Vận tốc đầu: `3.8 × (force/100)^1.35 × deliveryFactor × 0.92` m/s. Ra cơ Vừa: lực 41 ≈ 1.049 m/s; lực 100 ≈ 3.496 m/s. Đây là đường cong thiết kế để điều khiển, không phải phép đo lực cơ của người chơi.
- Tách vận tốc tịnh tiến và vận tốc quay tương đương Rω. Ma sát trượt dùng µg, cập nhật quay với quán tính cầu đặc I=2/5 mR²; sau khi hết trượt chuyển sang giảm tốc lăn. Ép phê ngang không quyết định trạng thái trượt/lăn; retro/đầu bi khởi tạo quay riêng.
- Tournament: giảm tốc lăn 0.125 m/s², µ trượt 0.18. Club: 0.16/0.20; Training: 0.20/0.22. Hai preset chậm hơn là lựa chọn mô hình, chưa đo thực nghiệm trên bàn 3C.
- Băng giữ hệ số đàn hồi hiện có; bổ sung mô-men xung lực pháp tuyến tại độ cao mũi băng 37 mm. Đây là xấp xỉ va chạm trong mặt phẳng.
- Không chặn số băng. Bi chạy tới khi dừng, với giới hạn an toàn hiện có. Replay mới lưu physicsVersion=2 và metersPerUnit; replay cũ thiếu version tiếp tục dùng mô hình 1.

## Cơ sở và giới hạn

Nghiên cứu [Mathavan et al., AJP 2009](https://drdavepoolinfo.com/physics_articles/ajp_09_hsv_article.pdf) đo giảm tốc lăn khoảng 0.124–0.126 m/s² và ma sát trượt khoảng 0.178–0.245 trên bàn snooker. Dùng làm mốc kỹ thuật ban đầu, không xem là hiệu chuẩn thực nghiệm cho bàn carom có sưởi. Kích thước mũi băng tham khảo [quy tắc UMB](https://www.umb-carom.org/uploads/documents/wifwnpfs.bz0.pdf).

Số băng phụ thuộc thế bi, góc, ép phê, loại bàn và ra cơ. Không bảo đảm một mức lực luôn có cùng số băng. Cần số đo vận tốc/quãng dừng của bàn thật để tinh chỉnh preset. Mô hình chưa mô phỏng biến dạng băng, nhảy bi và tương tác quay đầy đủ ba chiều.

## Đối chiếu cùng thế bi

Cue (18,52), vàng (70,34), đỏ (82,70), góc 30°, ép phê/retro 0, Vừa, Tournament. Quãng chạy là tổng đường đi của bi chủ; số băng tính cả ba bi.

| Lực | Thời gian tới dừng | Quãng bi chủ | Tổng chạm băng |
| --- | --- | --- | --- |
| 41, bản cũ | 35.117 s | 6.603 m | 11 |
| 25, bản mới | 3.117 s | 0.629 m | 0 |
| 41, bản mới | 4.567 s | 1.778 m | 0 |
| 60, bản mới | 5.258 s | 2.775 m | 3 |
| 80, bản mới | 6.383 s | 3.825 m | 4 |
| 100, bản mới | 7.475 s | 4.981 m | 6 |

## Xác minh

Test kiểm tra quãng dừng lăn 4 m từ 1 m/s với a=0.125 m/s² ở nhiều thang tọa độ, chuyển trượt sang lăn, lực tăng đơn điệu, lực 0, hồi quy lực 41 và tương thích replay cũ. Kiểm chứng giao diện lực 41/100 chạy hết lượt; nút đánh tiếp chỉ mở sau khi dừng.

Toàn bộ 59 test, lint, typecheck theo cấu hình project, formatter theo phạm vi script và build/module graph đều đạt. Thông tin chạy 43 giây ở tài liệu continuous-shots là bằng chứng lịch sử mô hình 1, đã được thay thế cho cú mới bằng hiệu chỉnh này.

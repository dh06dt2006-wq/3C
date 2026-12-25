# Physics version 4 — đường bi theo ép phê

## Nguyên nhân

Va chạm băng trước đây chỉ giảm tốc tiếp tuyến theo tỷ lệ cố định rồi cộng spin; spin sẵn có không tham gia đổi vận tốc bật băng. Spin ban đầu chỉ ở mức vài rad/s, không được quy đổi theo tốc độ cú đánh và bán kính. Ngoài ra UI mặc định chỉ hiện đoạn tới va chạm đầu tiên nên đoạn sau băng bị ẩn.

## Sửa

- Cú mới dùng version 4. Giữ đường cong lực version 3 và ma sát phiên bản 2, replay 1–3 dùng nguyên mô hình cũ.
- Ép phê ngang sinh vận tốc góc theo tốc độ đầu/bán kính và vị trí đầu cơ: omega = -1.25 × v/R × english/5. Đây là xấp xỉ xung lực lệch tâm với offset tối đa 0.5R.
- Băng: pháp tuyến hướng vào bàn n, tiếp tuyến t=Jn; vận tốc trượt tiếp xúc là v.t - Rω. Xung lực tiếp tuyến -slip/3.5 bị chặn bởi µ × xung lực pháp tuyến. Vận tốc ngang và spin cùng cập nhật với I=2/5 mR²; không tự bơm động năng vào tiếp xúc tiếp tuyến.
- Va chạm bi: slip gồm tốc độ tiếp tuyến tương đối và spin cả hai bi; khối lượng hiệu dụng cho cầu đặc bằng 1/7, giới hạn Coulomb, cập nhật spin hai bi cùng dấu mô-men thích hợp.
- Retro/đầu bi dùng quay ngang riêng, qua trượt–lăn và va chạm. Không trộn với ép phê ngang.
- Đường dự đoán đầy đủ của ba bi mặc định bật và tính lại bằng cùng engine chạy animation; nét đứt vẫn chỉ điểm chạm đầu. Có thể tắt đường dự đoán trong phần hỗ trợ ngắm.

## Hành vi và giới hạn

Cơ ngang trên mặt phẳng: chỉ ép phê ngang không làm bi lăn tự cong trên nỉ phẳng. Sự khác biệt rõ ở góc bật băng và throw khi va chạm bi. Đầu bi/retro có thể chuyển sang lăn trước khi đến bi mục tiêu; retro không bảo đảm giật lùi ở khoảng cách dài/lực thấp.

Tham khảo thực nghiệm/giải thích trực tiếp của [Dr Dave — Bank and kick effects](https://drdavepoolinfo.com/faq/bank-kick/effects/) và [Sidespin effects](https://drdavepoolinfo.com/faq/sidespin/aim/effects/). Hệ số hiện là mô hình đơn giản, chưa đo riêng từng bàn carom. Chưa mô phỏng cue-dependent squirt, swerve do nâng cơ, massé, nhảy bi hay biến dạng ba chiều của băng.

## Nghiệm thu

67 test đạt: đổi dấu spin đổi hướng bật băng; động năng tiếp xúc thụ động; spin đơn thuần không uốn đường lăn trên nỉ; đường trái/giữa/phải khác sau băng; draw/follow gần bi lùi/tiến; replay cũ và mới xác định. Lint, typecheck theo cấu hình, formatter và build đạt.

Browser cùng thế, lực 70, cùng điểm chọn băng: ép phê -5 chạm bi vàng ở khoảng 0.98s sau băng đầu 0.47s; ép phê +5 đi nhánh khác không chạm bi vàng. Đường dự đoán thay đổi ngay khi chọn thông số. Ảnh docs/qa/english-left.jpg và english-right.jpg.

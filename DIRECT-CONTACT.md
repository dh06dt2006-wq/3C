# Chọn điểm chạm trực tiếp và đánh liên tiếp

- Click/chạm đúng mặt bi vàng/đỏ để chọn bi và dày/mỏng. Ray từ camera giao mặt cầu; độ lệch ngang trong hệ trục cú đánh đổi thành góc tiếp xúc bằng asin, dùng cùng hình học bi ảo và engine. Không còn thay góc theo khoảng rê chuột ngoài bi. Chế độ canh cho phép kéo trên mặt bi; kéo nền ở chế độ thường vẫn xoay camera, hai ngón vẫn zoom.
- Click/chạm gần thành băng chọn băng trước, chiếu về biên tâm bi hợp lệ (cách mũi băng một bán kính). Có vòng xanh và nhãn Băng trước. Engine hướng vận tốc đầu vào điểm này; va chạm được mô phỏng tự nhiên, không ép thứ tự nên một bi chắn đường vẫn có thể bị chạm trước. Điểm được lưu trong replay/khóa cú đánh và phục hồi khi đánh lại.
- Khi cả ba bi dừng, thế cuối tự trở thành thế ngắm mới, nút chính đổi thành Đánh tiếp. Giữ nguyên camera/lực/ép phê; điểm ngắm cũ được xóa để chọn lại. Không tự phát cú đánh mới. Đánh lại cú trước và đặt lại thế ban đầu vẫn có nút riêng. Lượt chưa dừng do giới hạn bảo vệ không chuyển thế.
- Cơ nâng nhẹ đuôi để không xuyên thành bàn, camera Người chơi lùi để thấy thân cơ. Góc trên cao bao đủ mọi hướng cơ quanh bi chủ; khung không dịch chuyển khi đổi điểm ngắm. Khi tự chuyển thế, dữ liệu kết quả/replay của cú vừa đánh được giữ cho việc ghi nhận.

## Nghiệm thu

62 test đạt, gồm kiểm tra chọn mặt bi ở nhiều hướng bàn, bốn băng, loại bỏ click giữa nỉ/ngoài bàn, thứ tự băng trước, replay xác định, và thế xuất phát tiếp theo đúng vị trí cuối. Lint, typecheck theo cấu hình, formatter và build đạt.

Browser: click mặt bi đổi góc; click thành bàn đổi sang Băng trước; cú thử lực 70 có chạm băng dài trước va chạm bi vàng; kết thúc tự hiện Đánh tiếp và giữ thế cuối. Không ghi nhận lỗi/warning. Kiểm tra liên tiếp cú thứ hai từ thế cuối. Cảm ứng dùng cùng Pointer Events; chưa xác minh lại trên iPhone/iPad thật trong lần sửa này.

Không có Git metadata trong thư mục dự án, rà soát trực tiếp các file thay đổi: app.js, physics/engine.mjs, ui/game3d.mjs, ui/replay-model.mjs và tests/game3d.test.mjs.

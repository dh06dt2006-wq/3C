# Chuyển động camera

- Nội suy vị trí và hướng bằng đáp ứng mũ theo thời gian, không phụ thuộc số frame. Chuyển chế độ và zoom không nhảy ngay tới tọa độ mới. Tôn trọng prefers-reduced-motion.
- Bắt đầu xoay lấy vị trí, tiêu điểm và khoảng cách đang nhìn; không nhảy về góc Toàn bàn cố định. Kéo ngang xoay quanh bàn; kéo dọc đổi độ cao, giới hạn 0.18–1.4 rad để không lật góc nhìn.
- Zoom dùng tỷ lệ nhân, chuẩn hóa delta wheel theo pixel/line/page và giới hạn xung bất thường. Pinch giữ hai điểm; nhấc một ngón tái neo ngón còn lại, không sinh click chọn bi ngoài ý muốn.
- Chỉ cập nhật camera; không thay đổi frame vật lý hay kết quả cú đánh.

68 test đạt; kiểm tra hội tụ ở 30/60/120 fps, không overshoot, giới hạn góc và chế độ giảm chuyển động. Lint, typecheck theo cấu hình, formatter, build đạt. Browser kiểm tra kéo ngang/dọc từ góc Người chơi và xoay trong khi cú đánh đang chạy, không có error/warning. Đây không phải phép đo hiệu năng trên thiết bị thật; chưa kiểm chứng lại cảm ứng iPhone/iPad.

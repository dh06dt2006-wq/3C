# Điều khiển trên hình bi và lực giữa — physicsVersion 3

Lực mới dùng v = 4.2 × (force/100)^1.05 × hệ số ra cơ × 0.92 m/s. Ở ra cơ Vừa, lực 50 đạt khoảng 1.866 m/s, so với 1.371 m/s ở version 2. Lực 100 đạt 3.864 m/s. Giữ nguyên ma sát và giới hạn tới khi dừng. Đường cong là lựa chọn điều khiển mô phỏng, chưa hiệu chuẩn trên bàn thật; số băng phụ thuộc thế bi và spin. Replay version 1/2 không đổi cách tính.

Hai hình bi lớn hỗ trợ click, kéo, Pointer Events cảm ứng và bàn phím. Bi chủ chọn ép phê trái/phải và retro/đầu bi; chọn giữa để về 0. Bi ca-de chọn tiếp xúc dày/mỏng, đổi màu theo bi vàng/đỏ đang chọn. Thanh ép phê/retro cũ được ẩn khi có bàn 3D, vẫn giữ fallback 2D. Sau khi cú đánh dừng, ép phê/retro tự về 0 cho cú mới, giữ nguyên lực. Đánh lại cú trước vẫn phục hồi cấu hình gốc từ replay.

Góc Người chơi được lùi/nâng để thấy cơ, bi chủ và điểm tiếp xúc. Dải trạng thái chuyển ra ngoài canvas. Đường nét đứt chỉ đoạn từ bi chủ tới va chạm đầu tiên của mô phỏng, ẩn khi chạy và xóa khi chuyển thế cuối để không chỉ nhầm đường cũ.

Kiểm tra: 63 test, lint, typecheck theo cấu hình project, formatter và build. Browser: chọn ép phê 2, retro -3, góc khoảng 31° trên hai hình bi; lực 50 chạy tới dừng và trả spin về 0. Cảm ứng dùng chung Pointer Events; chưa kiểm chứng lại trên iPhone/iPad thật trong phiên này.

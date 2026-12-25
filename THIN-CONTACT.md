# Chạm mỏng 5% và lực +10%

Cú mới dùng physicsVersion 5. Vận tốc đầu bằng version 4 × 1.1 ở mọi mức lực/cách ra cơ; 0 vẫn bằng 0, thang lực vẫn 1–100. Giữ nguyên ma sát và mô hình spin. Quãng đi/số băng không tăng theo tỷ lệ cố định. Replay 1–4 vẫn dùng đúng mô hình cũ.

Giới hạn góc chọn ±asin(0.95) = ±71.8051°, tương ứng hiển thị độ dày (1−|sin góc|)×100 = 5%. Đồng bộ chọn trên hình bi, raycast trên bi 3D, bàn phím, chỉ báo và giới hạn ARIA. Helper chọn 2D dùng asin để mở tới cùng mức mỏng. Tỉ lệ độ dày là quy ước hình học UI hiện có, chưa là phép đo thực nghiệm vết tiếp xúc.

70 test đạt, thêm kiểm tra 5% hai phía, hình học chọn mặt bi và tỷ lệ vận tốc chính xác +10% cho ba cách ra cơ. Lint, typecheck theo cấu hình, formatter, build đạt. Browser hiển thị 5% dày và mô phỏng có va chạm với bi mục tiêu; console không có lỗi/warning.

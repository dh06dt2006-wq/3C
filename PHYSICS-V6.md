# Mô hình vật lý bản 6: chạm đúng lúc, khớp Bộ 50

Bản 6 là bản đang dùng (`CURRENT_SHOT.physicsVersion = 6`). Bản 1–5 giữ nguyên, cú đã lưu vẫn chạy lại bằng đúng bản lúc lưu.

## Vì sao cần bản mới

Bộ số chỉ dạy được khi bi trong app chạy đúng theo công thức. Ở bản 5, xoáy tắt quá nhanh (`spinDecay` 0,9 mỗi giây) nên bi mất ép phê trước khi tới băng ba. Điểm trúng lệch nhiều so với Bộ 50.

## Thay đổi

- **Hệ số riêng cho từng loại bàn** (`TABLE_PROFILES_V6`):

| Loại bàn | Tắt xoáy mỗi giây | Đàn hồi băng | Ma sát băng |
| --- | --- | --- | --- |
| Tournament | 0,1 | 0,83 | 0,12 |
| Club | 0,096 | 0,792 | 0,165 |
| Training | 0,089 | 0,736 | 0,225 |

- **Va chạm tính tại đúng lúc chạm.** Bản cũ phát hiện va chạm khi hai bi đã lấn vào nhau, nên hướng bật nhảy bậc theo độ dày: cùng dời 4,5° góc cắt, có chỗ điểm đánh gần như đứng yên, có chỗ nhảy hơn 8 điểm. Bản 6 lùi về lúc hai tâm cách nhau đúng hai bán kính, tính va chạm, rồi đi tiếp phần thời gian còn lại. Băng cũng xử lý như vậy.
- **Sự kiện có thêm** `at` (tọa độ 0–100 lúc chạm) và `running` ở lần chạm băng: 1 là ép phê thuận, −1 là ngược, 0 là gần như không.

## Hiệu chỉnh

`npm run calibrate` đánh bi chủ theo đúng tia của Bộ 50, lực 60, ép phê thuận 2 EP, không có bi cản, rồi so điểm chạm băng ba với công thức. Thêm `-- --search` để dò lại hệ số.

| Nhóm cặp số | Số cặp | Lệch hiệu dụng | Lệch lớn nhất | Mốc đặt ra |
| --- | --- | --- | --- | --- |
| Chuẩn, điểm đầu 35–50 | 14 | 0,91 | 1,61 | ≤ 2 |
| Kiểm tra, không dùng khi chỉnh | 8 | 0,42 | 0,70 | ≤ 2 |
| Mở rộng, điểm đầu 60–70 | 8 | 1,47 | 2,49 | ≤ 4 |

Đơn vị là điểm của Bộ 50, 10 điểm bằng một nút. Cặp 70 − 60 = 10 không đo được: đường quá đứng nên bi về băng dài trước khi tới băng ngắn.

## Giới hạn

- Hệ số được chỉnh cho **khớp công thức**, chưa đo trên bàn thật. Công thức cũng là xấp xỉ.
- Tâm nút lấy cách mép băng 9 cm (`DIAMOND_INSET`), đây là giả định. Đo được số thật thì sửa hằng số này rồi chạy lại hiệu chỉnh.
- Vẫn là mô phỏng phẳng: chưa có squirt, swerve, massé, bi nảy, biến dạng băng. Ba mức "Nhẹ, Vừa, Mạnh" chỉ nhân lực, không mô phỏng kiểu ra cơ.

## Khi đổi hệ số

Sau khi sửa engine hoặc `DIAMOND_INSET`, chạy `node scripts/generate-layouts.mjs` (khoảng 10 phút) để dựng lại thế bi mẫu và kho luyện mắt, rồi `npm test`. Đáp án huấn luyện viên đã gắn nằm trong hồ sơ theo mã thế, nên phải gắn lại nếu thế bi đổi.

Đổi hành vi sau khi bản 6 đã phát hành thì thêm bản 7, không sửa bản 6.

## Kiểm chứng

- `tests/physics-v6.test.mjs` so 30 cú của bản 1–5 với ảnh chụp lấy trước khi sửa (`tests/fixtures/legacy-physics.json`), sai khác tối đa 2·10⁻⁶.
- Cùng file kiểm tâm hai bi cách nhau đúng hai bán kính lúc chạm, và điểm chạm băng dời đều theo từng độ cắt.
- `tests/boso-solver.test.mjs` giữ các mốc hiệu chỉnh ở bảng trên.

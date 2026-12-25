# Bộ số — mô hình hệ thống số trên thành bàn

## Mô hình

Lấy cấu trúc mô hình "bộ số" từ app tham khảo (Bida3C Pro), viết lại nội dung cho 3C: mỗi hệ thống là một cách đánh số các điểm diamond trên thành bàn theo vai trò, kèm công thức tính và thế bi ví dụ đã được engine xác nhận.

- **Rail model**: băng dài 9 mốc diamond (position 0–8), băng ngắn 5 mốc (position 0–4), khớp chuẩn UMB cho bàn 2,84 × 1,42 m. `railToPoint(rail, position)` đổi ra tọa độ % 0–100 — cùng hệ tọa độ của `simulatePhysicsShot({aimPoint})`, nên điểm ngắm tính từ công thức đi thẳng vào engine không cần chuyển đổi.
- **Vai trò**: `startPoint` (xanh lá), `aimPoint` (vàng), `arrivalPoint` (đỏ) hoặc vai trò tự do. Mỗi nhãn có `value` dạng chuỗi cho phép số lẻ ("12.5", "6½").
- **Công thức**: `formulaTemplate` là chuỗi token `{value|result, roleId}` + `{operator, op}` với `op ∈ + − × ÷ =`. `evaluateFormulaTemplate` giải đúng một biến chưa điền theo quan hệ hai vế của dấu `=` (ví dụ 0-3-6: `start − aim = arrival`; System 50: `start + arrival = 50`). Hai biến trống trở lên → báo "chưa điền", không đoán.
- **Ép phê preset**: `english {side, vertical}` theo thang −5..5 của 3C (khác thang tip 0–100 của app tham khảo — chủ đích, để khớp trực tiếp `state.shotDraft`).

## Nguồn dữ liệu

`data/boso.json` (`schemaVersion 1`): `systems` + `lessons`, được nạp lúc khởi động qua `fetch("/data/boso.json")`, xác thực bằng `validateBosoDoc` trước khi merge vào `SYSTEMS` (không ghi đè id có sẵn). Fetch fail hoặc schema sai → giữ nguyên 8 hệ builtin, không chặn app.

Nội dung tự viết cho các hệ kinh điển public domain: 0-3-6, System 50, Hệ góc 4 băng, Hệ song song ép trái, Hệ băng dài ngược (5 hệ, 6 ví dụ, 4 bài học). Không chép bundle 477 mục của app tham khảo.

## Ví dụ thế bi

Mỗi ví dụ có `balls` + `aimPoint` + `shot` + `expected` (số băng, có điểm). Test `every boso example scores deterministically under CURRENT_SHOT` chạy lại toàn bộ ví dụ bằng engine v5 hai lần, yêu cầu events/final giống hệt nhau (determinism) và `caromResult` khớp `expected` — ví dụ không khớp sẽ làm test đỏ, không thể "bịa" thế bi ghi điểm.

## Sổ tay (notebook)

Lưu thế bi của người chơi: `notebook {sets, entries}` — entry có name, setId (nhóm "bộ"), tags, note, balls, shot. Tạo từ form trong Thư viện → tab Sổ tay, hoặc nút "Lưu vào sổ tay" trong Luyện tập. ▶ Xem bi chạy mô phỏng lại bằng engine. Đồng bộ localStorage `3c-notebook` + `PUT /api/profile` (server xác thực `notebook.sets` là mảng, backward-compat với client cũ).

## Gamification

- **Streak ngày tập**: `updateStreak` thuần (giảm test được) — mỗi ngày có cú lưu tăng 1, đứt một ngày về 1, cùng ngày không cộng dồn; `streakSummary` tính streak hiện tại cho Home/Profile/Luyện tập. Chỉ tính từ `ts` (ISO) của cú mới; cú cũ trước bản này không có `ts` nên không tính — giới hạn có chủ đích.
- **Đếm ngược 3-2-1** trước khi bi chạy trên cả 2D lẫn 3D (`startWithCountdown`, overlay trên khung bàn), hủy khi rời trang; tắt/bật ở Hồ sơ → "Tùy chọn luyện tập" (`gamification.countdown`).
- Bộ đếm: cú đã lưu, cú có điểm, ví dụ đã xem, bài đã học.

## Bài học

Section cuối trang Học viện: chips lọc theo mục (Hệ thống / Né đá / Gài sườn / Tips), mỗi bài gồm khối `text` (heading + body), `diagram` (mini-table 3 bi + điểm ngắm + caption) và `callout` (tip/warning). Đánh dấu đã học lưu vào `progress` với khóa `lesson-<id>`.

## Hành vi và giới hạn

Số băng/quãng đi trong ví dụ là kết quả của engine mô phỏng hiện tại (physicsVersion 5), chưa hiệu chuẩn bàn thật — không bảo đảm lặp lại đúng trên bàn ngoài đời. Streak dựa trên lịch thiết bị. Đếm ngược là tiện ích giao diện, không đổi tham số cú đánh. Định dạng giá trị hỗ trợ số nguyên, thập phân và ¼/½/¾.

## Nghiệm thu

95 test đạt (tăng từ 74): schema boso.json, mapping 4 rails + clamp, format giá trị ½/¾, giải công thức mọi hướng (0-3-6, System 50, nhân hệ số, từ chối 2 biến trống/toán tử lạ), merge không ghi đè, streak liên tiếp/đứt/cùng ngày, countdown 3-2-1, sổ tay shape JSON, 6 ví dụ deterministic + đúng expected, PUT profile nhận notebook/gamification và backward-compat, GET/PUT server roundtrip qua restart. Lint, typecheck theo cấu hình, formatter và build đạt (build xác nhận `dist/data/boso.json` tồn tại).

Browser: server dev phục vụ `/data/boso.json` 200 (5 hệ, 6 ví dụ, 4 bài học). Kiểm tra giao diện trên trình duyệt thật (learn hiển thị nhãn vai trò, formula tính live, playback ví dụ, tabs sổ tay, countdown, streak) cần làm thủ công trong phiên tiếp theo — phần logic và dữ liệu đã được test tự động phủ.

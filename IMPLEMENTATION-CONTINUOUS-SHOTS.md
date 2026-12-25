# Chọn bi, lực 100 và đánh liên tiếp

## Phạm vi đã hoàn thành

1. Chọn bi vàng hoặc đỏ làm mục tiêu bằng click trực tiếp hoặc danh sách Bi ca-de. Vòng chọn và hướng cơ/bi ảo dùng cùng targetBall với engine.
2. Chế độ Canh dày/mỏng cập nhật theo dịch chuyển ngang từ vị trí chọn bi, có phần trăm độ dày và phía trái/phải. Di chuyển dọc không thay đổi điểm chạm. Click để chốt; cảm ứng kéo ngang/thả dùng cùng đường xử lý. Preview được giới hạn tần suất để tránh tính toán trên mọi sự kiện chuột.
3. Lực 1–100 dùng đường cong vận tốc mới, đồng bộ hai thanh lực. Replay cũ thiếu powerScale vẫn dùng cách quy đổi lực cũ. Mọi replay mới lưu powerScale, targetBall và runToRest.
4. Lượt mới mô phỏng đến khi cả ba bi có vận tốc dưới ngưỡng dừng. Giới hạn bảo vệ 120 giây/step budget không được coi là đã dừng; không cho đánh tiếp hoặc lưu một kết quả chưa dừng. Bước phụ thích nghi giới hạn quãng dịch chuyển để chống bỏ sót va chạm ở lực cao.
5. Đánh tiếp từ thế cuối lấy bản sao vị trí cuối của cả ba bi và giữ thông số. Đánh lại cú trước phục hồi thế và thông số của cú đó; Đặt lại thế ban đầu phục hồi thế bài đã chọn. Cú đang chạy, kể cả khi tạm dừng, chặn đánh chồng và chỉnh cấu hình.
6. Tùy chọn phụ được thu gọn; mặt nỉ bớt chói; góc trên cao căn đủ viền bàn. HUD và thanh lực tách khỏi mặt bàn trên màn hình nhỏ. Bỏ dấu kéo điểm chạm cũ trong màn luyện tập.

## Bằng chứng kiểm chứng

- Browser: chọn bi đỏ bằng click trực tiếp; kéo chuột cập nhật từ chính diện sang khoảng 40° / 36% dày rồi chốt.
- Browser: lực 100 vào bi đỏ chạy trọn khoảng 43.142 giây, kết thúc ở 100% replay; Đánh tiếp chỉ mở sau khi bi dừng.
- Vị trí sau Đánh tiếp so khớp chính xác với engine: cue (41.56607126022975,95.46162337257378), vàng (58.23495061182897,35.3671115094709), đỏ (79.59683035144475,13.601391614262662). Thông số lực 100 và bi đỏ được giữ.
- Browser: Đánh lại cú trước trả về cue (18,52), vàng (70,34), đỏ (82,70), giữ lực và mục tiêu.
- WebGL ngắt có chủ đích: 2D vẫn thực hiện được cấu hình mới, chạy tới khi dừng, mở nút lưu/đánh tiếp và chuyển đúng sang thế cuối.
- 390px: document width 390; scene clientWidth/scrollWidth 364/364. 320px: document width 320; scene 294/294. HUD ở trên canvas, không đè lên mặt bàn. Viewport kiểm thử đã được reset.
- Nhật ký browser error/warning trống trong lượt nghiệm thu.
- Ảnh: docs/qa/continuous-shots-desktop.jpg và docs/qa/continuous-shots-mobile.jpg.

## Kiểm tra cuối

| Lệnh | Kết quả |
| --- | --- |
| npm test | 55/55 pass; gồm golden, chọn hai mục tiêu, lực 100, chuỗi ba cú, chống xuyên bi, ma trận 18 cấu hình lực/xoáy tối đa trên ba loại bàn, replay, persistence qua restart, pigment bốn chấm và canh ngang |
| npm run lint | Pass |
| npm run typecheck | Pass theo phạm vi strict của ui/replay-model.mjs |
| npm run format:check | Pass theo phạm vi cấu hình |
| npm run build | Pass; 9 module production được kiểm tra đường import |

## Điều chỉnh bề mặt và canh ngang

- Giảm độ bóng của bi, cơ và thành bàn bằng vật liệu roughness cao, không kim loại.
- Bốn chấm là pigment texture trên cùng mặt cầu, không còn các sphere con nhô ra ngoài. Dấu ép phê/điểm ngắm cũng ôm sát mặt cầu. Texture được giải phóng khi đóng scene.
- Thành gỗ và băng dùng mỗi loại một khung extrusion có lỗ, nối kín bốn góc; giữ nguyên kích thước lòng bàn và biên vật lý.
- Browser kiểm chứng: chọn bi vàng rồi kéo dọc giữ 0°; kéo ngang +100px cho +20° / 66% dày phải; kéo ngang -100px cho -20° / 66% dày trái. Nhật ký lỗi/cảnh báo trống.
- Ảnh nghiệm thu mới: docs/qa/matte-table.jpg (góc bàn liền), docs/qa/matte-closeup.jpg (bi/chấm/cơ ít bóng).

## Rà soát và giới hạn

Các file logic chính: app.js, physics/engine.mjs, ui/game3d.mjs, ui/replay-model.mjs, ui/game3d.css; test cập nhật ở tests/game3d.test.mjs và tests/server.test.mjs. Không có Git metadata tại thư mục dự án nên rà soát trực tiếp nguồn thay cho git diff. Không tìm thấy TODO/FIXME trong phần mã liên quan.

Physics vẫn là mô hình phẳng phục vụ huấn luyện với hình ảnh 3D, chưa phải mô hình được hiệu chuẩn bằng đo đạc bàn thật. Kiểm tra responsive là trên trình duyệt desktop; không suy diễn thành số FPS trên điện thoại. Mở ứng dụng qua HTTP tại http://localhost:4173/#practice thay cho file:// để tải module và lưu dữ liệu qua API.

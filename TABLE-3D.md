# Bàn 3D: luyện bộ số và thế bi ngay trên bàn

Trang `#ban`, mục **Bàn 3D** trên thanh điều hướng.

## Người học làm gì ở đây

1. Chọn bộ số (Bộ 50, Plus System, bộ tự thêm có thang số) hoặc **Thế tự do**.
2. Đọc đề: "Đưa bi chủ về 25 ở băng thứ ba. Đánh vào số mấy?"
3. Chọn điểm đánh: kéo đĩa vàng trên băng, kéo thanh trượt hoặc bấm − / +.
4. Bấm **Đánh**. App chạy cú, ghi 1, 2, 3 ở các lần chạm băng, rồi cho biết số chuẩn, bi về đâu, có điểm hay không, và vẽ đường đúng cạnh đường vừa đánh.

| Kiểu tập | Thế bi lấy từ đâu |
| --- | --- |
| Thế mẫu | 14 thế Bộ 50, 8 thế Plus System, 5 thế tự do trong `data/boso.json` |
| Ngẫu nhiên | Sinh tại chỗ bằng `physics/layouts.mjs`, chỉ hiện khi engine xác nhận ghi điểm. Tìm quá 1,2 giây thì lấy một thế mẫu lật sang góc khác |
| Tự đặt bi | Kéo ba bi, chọn điểm trúng và kiểu cú; app tính điểm đánh rồi cho đánh thử |

| Trợ giúp | Trên bàn hiện gì |
| --- | --- |
| Tính hộ | Cả ba số, đổi theo điểm đánh. Lượt này không tính điểm |
| Hiện số (mặc định) | Số trên băng, tia ngắm, điểm trúng; người học tự đọc điểm đầu |
| Không số | Không số, không tia |

Địa chỉ: `#ban/<bộ số>`, `#ban/<mã thế mẫu>`, `#ban/ngau-nhien`, `#ban/tu-dat`. Nút "Đánh trên Bàn 3D" ở Bộ số, Giáo trình và Luyện mắt mở thẳng thế đó. Đề luyện mắt không nằm trong Thế mẫu, để không lộ đáp án.

## Chấm

- Đúng khi điểm đánh lệch không quá 2 (Bộ 50) hoặc 0,25 (Plus System). Đây là mức app tự đặt, không phải số đo ngoài bàn.
- Chỉ lần đánh đầu của mỗi lượt mở thế được lưu (`kind: "ban3d"`, kỹ năng Tính số; thế tự do tính vào Độ dày). Xem mẫu hoặc bật Tính hộ thì không lưu.
- Thế chạm bi trước: app tìm độ dày để bi chủ đi theo đúng số người học chọn, nên bài này chỉ chấm việc tính số.

## Cấu trúc

| File | Việc |
| --- | --- |
| `ui/drill-model.mjs` | Đổi điểm đánh thành cú đánh, chấm, sinh và lật thế. Thuần, không DOM |
| `ui/pages/table3d.mjs` | Trang. `tableModel(ctx)` quyết định vẽ gì lên bàn, dùng chung cho 3D và 2D |
| `ui/table-scene.mjs` | Sân khấu Three.js: máy quay, nhãn số, tia, kéo thả, chạy cú |
| `ui/table-mesh.mjs` | Hình bàn, bi, cơ, ánh sáng. Trang Đánh tự do (`ui/game3d.mjs`) dùng chung |
| `physics/layouts.mjs` | Bày thế và kiểm bằng engine; `scripts/generate-layouts.mjs` dùng cùng hàm |

Mọi đường bi đều từ `runShot` → `simulatePhysicsShot`, không tính lại ở nơi khác. `bind` của trang trả về hàm dọn; `app.js` gọi hàm này khi rời trang để giải phóng WebGL. Bàn chỉ vẽ lại khi có gì thay đổi.

Hai chỗ khác cũng đổi theo: trang "Bàn tập" nay tên là **Đánh tự do**, và ở Plus System số điểm trúng nằm phía trong băng (cả bàn 2D) vì trước đó chồng khít lên số điểm đầu.

Trên mọi cỡ màn hình, thanh nút (Đánh, Thế tiếp) dính ở đáy. Khi xếp dọc, bàn dính ở trên và trang tự cuộn để khung kết quả không bị bàn che (`revealOffset`). Điện thoại xoay ngang thì bàn và bảng điều khiển nằm cạnh nhau.

## Giới hạn

- Luôn dùng bàn thi đấu của engine v6, vì số của các thế mẫu được kiểm trên bàn đó. Chưa đo theo bàn thật.
- Vân gỗ, nỉ, ánh sáng chỉ để nhìn, không ảnh hưởng vật lý.
- Máy không có WebGL thì dùng bàn 2D với cùng bài tập; khi đó chọn điểm đánh bằng thanh trượt.
- Thế tự do chỉ cho chỉnh độ dày (hoặc chỗ chạm băng); ép phê và lực giữ theo thế.

## Kiểm chứng

- `tests/table3d.test.mjs`, 20 test: mọi thế mẫu đánh đúng số thì ghi điểm; mọi thế lật sang ba góc còn lại vẫn đúng; mọi số chọn được đều ra cú đánh; đáp án không lộ trước khi đánh; mọi kiểu tập vẽ được cả khi chưa tải xong dữ liệu.
- Bộ sinh thế sau khi tách ra `physics/layouts.mjs` cho lại đúng từng byte `boso.json` và `quiz.json`.
- Chrome 1280, 1440, 1680, 820 và 390 px: kéo đĩa vàng, kéo bi bằng chuột và cảm ứng, vuốt chỗ trống vẫn cuộn trang, đổi góc nhìn, dùng phím, rời trang rồi quay lại, tắt WebGL. Không lỗi console, không tràn ngang. Chạy bằng bộ dựng hình phần mềm; chưa đo tốc độ trên điện thoại thật.
- Đã đánh thử ở 390×844, 360×640, 844×390, 820×1180, 1280×720, mỗi cỡ bắt đầu từ ba vị trí cuộn khác nhau: lần nào cũng thấy dòng kết quả sau khi đánh.
- Ảnh: `docs/qa/table3d-result.jpg`, `docs/qa/table3d-cue-view.jpg`, `docs/qa/table3d-mobile.jpg`.

# Bàn 3D: luyện bộ số và thế bi ngay trên bàn

Trang `#ban`, mục **Bàn 3D** trên thanh điều hướng.

## Người học làm gì ở đây

1. Chọn bộ số (Bộ 50, Plus System, Tüzül ngắn–dài–ngắn, Tüzül ¼ bàn, A băng chạm dài, Ngắn–dài–ngắn nhân, Ba băng con không ép phê, Tüzül MOL, bộ tự thêm có thang số) hoặc **Thế tự do**. Chín bộ chỉ tính số không có ở đây, lý do ở `BOSO-SYSTEMS.md`.
2. Đọc đề: "Đưa bi chủ về 25 ở băng thứ ba. Đánh vào số mấy?"
3. Chọn điểm đánh: kéo đĩa vàng trên băng, kéo thanh trượt hoặc bấm − / +.
4. Bấm **Đánh**. App chạy cú, ghi 1, 2, 3 ở các lần chạm băng, rồi cho biết số chuẩn, bi về đâu, có điểm hay không, và vẽ đường đúng cạnh đường vừa đánh.

| Kiểu tập | Thế bi lấy từ đâu |
| --- | --- |
| Thế mẫu | 14 thế Bộ 50, 8 thế Plus System, 10 thế cho Tüzül ngắn–dài–ngắn, Tüzül ¼ bàn và Ba băng con, 8 thế cho A băng chạm dài, Ngắn–dài–ngắn nhân và MOL, 5 thế tự do trong `data/boso.json` |
| Ngẫu nhiên | Sinh tại chỗ bằng `physics/layouts.mjs`, chỉ hiện khi engine xác nhận ghi điểm. Tìm quá 1,2 giây thì lấy một thế mẫu lật sang góc khác |
| Tự đặt bi | Kéo ba bi, chọn điểm trúng và kiểu cú; app tính điểm đánh rồi cho đánh thử |

| Trợ giúp | Trên bàn hiện gì |
| --- | --- |
| Tính hộ | Cả ba số, đổi theo điểm đánh. Lượt này không tính điểm |
| Hiện số (mặc định) | Số trên băng, tia ngắm, điểm trúng; người học tự đọc điểm đầu |
| Không số | Không số, không tia |

Địa chỉ: `#ban/<bộ số>`, `#ban/<mã thế mẫu>`, `#ban/ngau-nhien`, `#ban/tu-dat`. Nút "Đánh trên Bàn 3D" ở Bộ số, Giáo trình và Luyện mắt mở thẳng thế đó. Đề luyện mắt không nằm trong Thế mẫu, để không lộ đáp án.

## Chấm

- Đúng khi điểm đánh lệch không quá 2 (Bộ 50, Tüzül, hai bộ nhân), 3 (MOL), 0,5 (Ba băng con) hoặc 0,25 (Plus System). Đây là mức app tự đặt, không phải số đo ngoài bàn.
- Chỉ lần đánh đầu của mỗi lượt mở thế được lưu (`kind: "ban3d"`, kỹ năng Tính số; thế tự do tính vào Độ dày). Xem mẫu hoặc bật Tính hộ thì không lưu.
- Thế chạm bi trước: app tìm độ dày để bi chủ đi theo đúng số người học chọn, nên bài này chỉ chấm việc tính số.

## Cấu trúc

| File | Việc |
| --- | --- |
| `ui/drill-model.mjs` | Đổi điểm đánh thành cú đánh, chấm, sinh và lật thế. Thuần, không DOM |
| `ui/pages/table3d.mjs` | Trang. `tableModel(ctx)` quyết định vẽ gì lên bàn, dùng chung cho 3D và 2D |
| `ui/table-scene.mjs` | Sân khấu Three.js: máy quay, nhãn số, tia, kéo thả, chạy cú |
| `ui/table-mesh.mjs` | Hình bàn, bi, cơ, ánh sáng. Trang Đánh tự do (`ui/game3d.mjs`) dùng chung |
| `ui/soft-renderer.mjs` | Vẽ cùng cảnh Three.js đó bằng Canvas thường khi không có WebGL; `createRenderer` chọn bản nào |
| `physics/layouts.mjs` | Bày thế và kiểm bằng engine; `scripts/generate-layouts.mjs` dùng cùng hàm |

Mọi đường bi đều từ `runShot` → `simulatePhysicsShot`, không tính lại ở nơi khác. `bind` của trang trả về hàm dọn; `app.js` gọi hàm này khi rời trang để giải phóng WebGL. Bàn chỉ vẽ lại khi có gì thay đổi.

Hai chỗ khác cũng đổi theo: trang "Bàn tập" nay tên là **Đánh tự do**, và ở Plus System số điểm trúng nằm phía trong băng (cả bàn 2D) vì trước đó chồng khít lên số điểm đầu.

Trên mọi cỡ màn hình, thanh nút (Đánh, Thế tiếp) dính ở đáy; trên điện thoại nó nằm ngay trên thanh điều hướng, và hàng chỉnh điểm đánh dính trên nó. Khi xếp dọc, bàn dính ở trên và trang tự cuộn để khung kết quả không bị bàn che (`revealOffset`). Điện thoại xoay ngang thì bàn và bảng điều khiển nằm cạnh nhau.

## Laptop không có tăng tốc đồ họa

Chrome tắt tăng tốc đồ họa, máy ảo, máy điều khiển từ xa hoặc card bị chặn thì không có WebGL. Trước đây hai trang 3D rơi về bàn 2D; nay app tự vẽ bàn 3D bằng Canvas.

- `createRenderer` thử WebGL với `failIfMajorPerformanceCaveat`. Không có, hoặc chỉ có WebGL chạy bằng CPU, thì dùng `createSoftRenderer`. Bản này nhận đúng cảnh và máy quay của Three.js, nên xoay, phóng, kéo đĩa vàng, kéo bi, chạy cú đều như nhau.
- Không có bộ đệm độ sâu. Thứ tự vẽ dựa vào hình bàn: nền, chân, nỉ, thành phía xa, bi và cơ từ xa tới gần, thành phía gần, nhãn. Ảnh nền và bàn được giữ lại khi máy quay đứng yên.
- Khác bản WebGL: bóng đơn giản hơn, gỗ và bi không phản chiếu.
- Card đồ họa bị ngắt quá 1,5 giây thì trang tự chuyển sang bản nhẹ. Bàn 2D chỉ còn dùng khi trình duyệt không cho cả Canvas.
- `?3d=nhe` hoặc `?3d=gl` trước dấu `#` ép một bản, để so sánh hoặc tìm lỗi.
- Trên laptop có thêm nút − / + và **Toàn màn hình**. Máy chạy chậm thì app tự giảm độ nét một lần (cả hai bản).

## Dùng chung với lớp học và thi đấu

Khung bàn nằm ở `ui/stage.mjs` (`stageHtml`, `mountStage`), dùng cho Bàn 3D, lớp học, trận đấu và đua bộ số. `bind(ctx, param, link)` của trang này nhận `link` để nối với máy kia; không có `link` thì trang chạy một mình như trước. Cảnh 3D có thêm nét vẽ (`setStrokes`), con trỏ (`setPointer`), đường ngắm kéo được (`setSight`) và ba kiểu đường bi (`setTrail`). Xem `ONLINE.md`.

## Giới hạn

- Luôn dùng bàn thi đấu của engine v6, vì số của các thế mẫu được kiểm trên bàn đó. Chưa đo theo bàn thật.
- Vân gỗ, nỉ, ánh sáng chỉ để nhìn, không ảnh hưởng vật lý.
- Thế tự do chỉ cho chỉnh độ dày (hoặc chỗ chạm băng); ép phê và lực giữ theo thế.

## Kiểm chứng

- `tests/table3d.test.mjs`, 20 test: mọi thế mẫu đánh đúng số thì ghi điểm; mọi thế lật sang ba góc còn lại vẫn đúng; mọi số chọn được đều ra cú đánh; đáp án không lộ trước khi đánh; mọi kiểu tập vẽ được cả khi chưa tải xong dữ liệu.
- Bộ sinh thế sau khi tách ra `physics/layouts.mjs` cho lại đúng từng byte `boso.json` và `quiz.json`.
- Chrome 1280, 1440, 1680, 820 và 390 px: kéo đĩa vàng, kéo bi bằng chuột và cảm ứng, vuốt chỗ trống vẫn cuộn trang, đổi góc nhìn, dùng phím, rời trang rồi quay lại. Không lỗi console, không tràn ngang. Chạy bằng bộ dựng hình phần mềm; chưa đo tốc độ trên điện thoại thật.
- Đã đánh thử ở 390×844, 360×640, 844×390, 820×1180, 1280×720, mỗi cỡ bắt đầu từ ba vị trí cuộn khác nhau: lần nào cũng thấy dòng kết quả sau khi đánh.
- `tests/soft-renderer.test.mjs`, 6 test: vị trí bi khớp phép chiếu của Three.js, bi gần che bi xa, thành gần che bi, không vẽ lại bàn khi máy quay đứng yên, vật ẩn không vẽ, chọn đúng bản vẽ.
- Bản nhẹ, Chrome tắt hẳn 3D (`--disable-gpu --disable-3d-apis`): 1366×768, 1440×900 nét gấp đôi, 1280×720, 820×1180, 844×390, 390×844, không lỗi console. Bi chạy 16,7 ms mỗi khung; ép CPU chậm 4 lần còn 17–20 ms, lúc đang đổi góc 44–77 ms. Đo trên máy kiểm, chưa đo trên laptop thật.
- Ngắt WebGL giữa chừng ở cả `#ban` và `#practice`: sau 1,5 giây chuyển sang bản nhẹ và đánh tiếp được.
- Ảnh: `docs/qa/table3d-soft.jpg` (bản nhẹ trên laptop), `docs/qa/table3d-result.jpg`, `docs/qa/table3d-cue-view.jpg`, `docs/qa/table3d-mobile.jpg`.

# Bộ số: thang số, bộ giải và thế bi mẫu

## Bảy bộ đang tính được

| Bộ | Công thức | Thứ tự băng | Ép phê | Bàn 3D |
| --- | --- | --- | --- | --- |
| Bộ 50 | đầu − đánh = trúng | dài → ngắn → dài | thuận, 2–3 EP | có |
| Plus System | đầu + đánh = trúng | ngắn → dài → dài | thuận, 2–3 EP | có |
| Tüzül ngắn–dài–ngắn | đầu + giá trị ép phê − đánh = trúng | ngắn → dài → ngắn | thuận, 1–3 EP | có, ở 1 EP |
| Tüzül ¼ bàn | như trên | dài → ngắn → dài, trong hai nút sát góc | thuận, 1–3 EP | có, ở 1–2 EP |
| Tüzül không ép phê | đầu − đánh = trúng × 1,5 | ngắn → dài → ngắn | không | chỉ tính số |
| Tüzül không ép phê ¼ bàn | như trên | dài → ngắn → dài, trong hai nút sát góc | không | chỉ tính số |
| Tüzül hai lần băng dài | giá trị ép phê − đầu − đánh = trúng | dài → ngắn → dài đó → ngắn | ngược, 2–3 EP | chỉ tính số |

Mỗi bộ ghi nguồn trong `sources`. Năm bộ Tüzül lấy thang số, công thức và ví dụ từ bản tiếng Việt của sách Murat Tüzül; lời giảng viết lại, hình tự vẽ. Test chép 25 ví dụ in trong nguồn và đòi công thức của app ra đúng từng số.

### Giá trị ép phê

Tüzül gọi là *table value*: 1 EP = 5, 2 EP = 10, 3 EP = 15 (bộ hai lần băng dài tính gấp đôi). Sách dặn mỗi bàn có giá trị riêng, phải tự đo. Trong app:

- `spinValue` là giá trị của 1 EP, `conditions.ep` là khoảng sách có số. `atEp(system, ep)` điền giá trị vào công thức; bộ không có `spinValue` giữ nguyên.
- Bàn thật khác sách thì nhập cú mốc ở `#calc`, cùng chỗ với Bộ 50. Nhập cú mốc ở đúng mức ép phê hay dùng.

### Bộ nào lên bàn mô phỏng

`npm run calibrate:all` đánh thẳng từng cặp số khi không có bi cản rồi đo bi về lệch bao nhiêu. Bộ lên Bàn 3D khi ít nhất 40% cặp số khớp (`tolerance.fit`) và 75% gần đúng (`tolerance.near`) ở mọi mức ép phê trong `tableEp`.

| Bộ | Mức | Khớp | Gần đúng | Lệch trung bình |
| --- | --- | --- | --- | --- |
| Bộ 50 | 2 EP | 91% | 100% | 0,0 |
| Plus System | 2 EP | 50% | 100% | −0,4 nút |
| Tüzül ngắn–dài–ngắn | 1 EP | 45% | 90% | −0,9 điểm, khoảng 6 cm |
| Tüzül ngắn–dài–ngắn | 2 EP | 20% | 60% | −1,7 điểm |
| Tüzül ¼ bàn | 1 EP | 92% | 92% | +0,2 điểm |
| Tüzül ¼ bàn | 2 EP | 76% | 100% | −0,8 điểm, khoảng 3 cm |
| Tüzül không ép phê | 0 EP | 0% | 33% | +4,8 điểm, gần nửa nút |
| Tüzül không ép phê ¼ bàn | 0 EP | 0% | 73% | +2,9 điểm |
| Tüzül hai lần băng dài | 3 EP | 0% | 0% | −10,9 điểm, hơn một nút |

Bộ không đạt mang `simulated: false`: vẫn đọc và tính số được, nhưng không có thế mẫu, không vào Bàn 3D, Luyện mắt, bảng chọn bộ số hay form gắn đáp án. Lệch này là giới hạn của mô phỏng, không phải bằng chứng sách sai: engine bản 6 được chỉnh theo Bộ 50 ở 2 EP, nên cú không ép phê chạy dài hơn và cú ép phê mạnh chạy ngắn hơn. Sửa phải lên bản vật lý mới, và cần số đo bàn thật.

### Bộ chưa đưa vào

- **Hệ 3-6-9** (có nguồn): điểm đầu đọc từ góc đối diện qua bi chủ, điểm trúng ở băng thứ hai, công thức đổi theo từng khoảng. Bộ giải hiện chưa đọc được kiểu này.
- **Tüzül điểm cộng (cưa băng dài)**: thang điểm trúng đổi theo điểm đầu, bộ giải chưa đọc được. **MOL** và **double băng ¼ bàn** có trong cùng nguồn, chưa xem.
- Bộ góc ngắn của Jim Shovak, bộ cúp của vncarom: nguồn thiếu số hoặc ví dụ mâu thuẫn nhau.

Bốn bộ cũ không tìm được tài liệu xác nhận (0-3-6, hệ góc, hệ song song, hệ băng dài ngược) chuyển sang nhóm **Chưa kiểm chứng** và bỏ hết thế bi mẫu. "System 50" và "Corner 50" cũ mô tả sai Bộ 50 nên đã gộp vào `bo-50`; dấu trang và tiến độ của người học được chuyển theo (`RENAMED_SYSTEMS`).

## Thang số

`data/boso.json` dùng `schemaVersion: 2`. Mỗi bộ khai báo ở một hướng chuẩn (xuất phát góc dưới bên trái); ba hướng còn lại có được bằng phép lật bàn, kể cả bên ép phê.

```json
"scales": {
  "start":   [{ "rail": "long-bottom", "read": "ray",  "from": 0, "to": 6, "value": 50, "step": -5 }],
  "aim":     [{ "rail": "long-top",    "read": "ray",  "from": 8, "to": 1, "value": 0,  "step": 10 }],
  "arrival": [{ "rail": "long-bottom", "read": "edge", "from": 8, "to": 1, "value": 0,  "step": 10 }]
}
```

- `from`, `to` là vị trí nút: băng dài 0–8 từ trái sang, băng ngắn 0–4 từ trên xuống.
- `read: "ray"` đọc tại tâm nút, nằm sau mép băng 9 cm. `read: "edge"` đọc tại mép băng.
- `spinValue`, `tableEp`, `simulated`: xem hai mục trên. `home` là góc bàn mà cú hay xuất phát ở hướng chuẩn, để máy tính chọn hướng; bỏ trống là góc dưới trái.
- `formulaTemplate` nhận thêm hai vai trò không đọc trên băng: `spin` (giá trị ép phê) và `factor` (hệ số cố định). `equationHtml` hiện hai loại này bằng màu phụ.
- `corrections` là bảng sai số, nội suy giữa các mốc. `tolerance` quyết định "hợp", "gần đúng" hay "không theo bộ số".

## Bộ giải (`ui/boso-solver.mjs`)

`solveSystem({system, origin, arrival, orientation})` tìm tia đi qua bi chủ sao cho ba số thỏa công thức. Điểm đầu đọc từ **hướng cơ kéo dài về sau**, nên thay đổi theo điểm đánh; bộ giải quét rồi chia đôi tới khi khớp. Khi không có lời giải, hàm trả lý do bằng tiếng Việt.

Thứ tự bù: bảng sai số trước, rồi độ lệch riêng của bàn. Độ lệch của bàn là trung vị của ít nhất 5 cú mốc người học nhập ở trang Máy tính.

`solveBallFirst` (`physics/route.mjs`) dùng cho cú chạm bi trước: tìm độ dày để bi chủ rời bi đầu theo đúng tia. Điểm đầu tính tại **chỗ bi chủ lúc chạm bi**. Hàm quét 37 góc cắt, mỗi chỗ đổi dấu chia đôi thêm tối đa 8 lần.

## Thế bi mẫu

14 thế Bộ 50, 8 thế Plus System, 10 thế cho mỗi bộ Tüzül trên bàn và 5 thế tự do do `scripts/generate-layouts.mjs` dựng. Mỗi bộ thêm sau dùng hạt giống ngẫu nhiên riêng nên thế của các bộ trước không đổi. Test chạy lại từng thế và đòi: ghi điểm, đúng số băng, không đá bi, đúng thứ tự băng, đúng bên ép phê, số ghi trên thẻ khớp đường bi. Sai một điều là test đỏ.

Luyện mắt có 70 thế: 22 Bộ 50, 14 Plus System, 10 cho mỗi bộ Tüzül trên bàn, 14 thế không hợp bộ nào. Bốn thế "không hợp bộ nào" cũ (`the-39`, `the-42`, `the-43`, `the-45`) nay hợp một bộ Tüzül nên đã rút, thay bằng `the-71`–`the-74`. Mã thế không bao giờ chuyển sang thế khác, vì lịch ôn và đáp án huấn luyện viên lưu theo mã. Đề luyện mắt ghi rõ mức ép phê, do cùng một thế mà ép phê khác thì ra số khác.

Kiểm trên Chromium không có tăng tốc đồ họa, ở 320, 390 và 1366 px: đọc bài, máy tính, thế mẫu, ngẫu nhiên, tự đặt bi, đổi ép phê, bảng chọn bộ số. Không lỗi, không tràn ngang. Ảnh: `docs/qa/bo-so-tuzul-*.jpg`.

## Trạng thái nội dung

- **Chưa kiểm chứng**: không có nguồn.
- **Có nguồn, chờ duyệt**: có tài liệu dẫn, chưa có huấn luyện viên xem.
- **Đã duyệt bởi …**: huấn luyện viên bấm duyệt ở `#admin`. Sửa nội dung thì dấu duyệt tự mất, vì dấu gắn với vân tay nội dung.

Hiện **chưa mục nào được duyệt**; test chặn việc nội dung trong repo tự nhận là đã duyệt.

## Sổ tay và chuỗi ngày tập

Sổ tay lưu thế bi kèm cả phiên bản vật lý, bi chạm trước, góc cắt và điểm ngắm. Trước đây phát lại bị mất ép phê; mục cũ không ghi phiên bản thì chạy bằng bản 5 như lúc lưu. Chuỗi ngày tập tính theo giờ trên máy, trước đây theo UTC nên tập trước 7 giờ sáng ở Việt Nam bị tính vào hôm trước.

## Giới hạn

Số liệu đến từ mô phỏng, xem [PHYSICS-V6.md](PHYSICS-V6.md). Bộ tự thêm qua form chỉ hỗ trợ công thức cộng hoặc trừ, một đoạn thang cho mỗi vai trò.

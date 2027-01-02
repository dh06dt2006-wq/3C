# Học 3 băng trong app: giáo trình, luyện mắt, kỹ thuật, tiến độ

## Các trang

| Địa chỉ | Nội dung |
| --- | --- |
| `#home` | Hôm nay tập gì: một thế mẫu đổi theo ngày, tối đa 3 bài kèm lý do lấy từ kết quả đã lưu, sáu kỹ năng |
| `#course` | Giáo trình Bộ 50, 6 bài, mỗi bài 5 bước: hiểu, xem, tính, đánh thử, ghi kết quả |
| `#learn` | Các bộ số, bộ có nguồn đứng trước: Bộ 50, Plus System, 7 bộ Tüzül và 8 bộ khác |
| `#calc` | Máy tính cho cả 7 bộ: kéo bi, chọn điểm trúng, ra điểm đầu và điểm đánh |
| `#quiz` | Luyện mắt: 10 thế, 20 giây mỗi thế, chấm riêng chọn bộ và tính số |
| `#technique` | Ra cơ, thang lực, ép phê và lực, tư thế, so mình với video mẫu |
| `#ban` | Bàn 3D: đọc số trên băng, chọn điểm đánh, đánh và chấm. Xem `TABLE-3D.md` |
| `#practice` | Đánh tự do trên bàn 3D, thêm bảng "Thế này dùng bộ nào?". Địa chỉ cũ `#table` mở cùng trang này |
| `#analytics` | Sáu kỹ năng, độ lệch, mục tiêu |
| `#admin` | Duyệt nội dung, gắn đáp án luyện mắt, thêm video, thêm bộ số |
| `#profile` | Xuất và nhập dữ liệu, tùy chọn |

Khung app, màu, font và cách xếp trên từng cỡ màn hình: xem `INTERFACE.md`. Mã trang nằm trong `ui/pages/`. Mỗi trang có `render(ctx, param)` trả HTML và `bind(ctx, param)` gắn sự kiện, nên `render` chạy được trong test không cần trình duyệt. `ctx` do `app.js` dựng.

## Chọn bộ số cho một thế bi

`physics/system-advisor.mjs` thử khoảng 2.300 cách đánh, giữ các cú engine xác nhận ghi điểm, rồi đối chiếu thứ tự băng, bên ép phê và điểm trúng với từng bộ. Trả tối đa 3 phương án: **hợp bộ số**, **gần đúng** hoặc **không theo bộ số**, kèm lý do. Luật cố định, không dùng mô hình ngôn ngữ, không gửi dữ liệu đi đâu.

Chế độ "Tự chọn trước" giấu đáp án tới khi người học chọn; kết quả tính vào kỹ năng Đọc thế.

## Điểm kỹ năng

- Sáu kỹ năng: đọc thế, tính số, độ dày, phát lực, tư thế, điều bi.
- Dưới 5 kết quả thì đếm bằng năm chấm, không cho điểm.
- Lấy 20 kết quả gần nhất; kết quả trên bàn thật nặng gấp đôi mô phỏng.
- Thế trả lời sai quay lại sau 1, 3, 7, 14 ngày. Sai lần nữa thì về mốc đầu.

## Dữ liệu người học

Hồ sơ bản 2 (`ui/profile-model.mjs`). Hồ sơ cũ được nâng cấp khi mở app và lưu bản sao ở `localStorage["3c-backup-v1"]`. Nhập file thay toàn bộ dữ liệu, sau khi hỏi lại và lưu bản đang có ở `3c-backup-import`. File hỏng, file của app khác hoặc của bản mới hơn bị từ chối.

Video người học tự quay chỉ mở tại chỗ bằng `URL.createObjectURL`, không lưu và không tải đi.

## Server

Chỉ nghe trên máy này (`127.0.0.1`). Muốn thử trên điện thoại cùng mạng: `HOST=0.0.0.0 npm start`, khi đó mọi máy trong mạng mở được app và hồ sơ. Server chỉ phục vụ danh sách file app cần; trước đây phục vụ cả thư mục, gồm `data/profile.json` và `.git`.

## Bản chạy trên GitHub Pages

`.github/workflows/pages.yml` chạy đủ test, lint, typecheck, format và build mỗi khi `main` thay đổi; đạt hết mới đưa `dist/` lên `https://dh06dt2006-wq.github.io/3C/`. Pages đã bật ngày 26/12/2026 (Settings → Pages → Source: GitHub Actions); repo khác muốn dùng workflow này thì phải bật tương tự.

Trên Pages không có server nên khác bản chạy trên máy:

- Dữ liệu chỉ nằm trong trình duyệt của từng người, không ai thấy của ai. Đổi máy hoặc xóa dữ liệu trình duyệt là mất, trừ khi đã xuất file ở `#profile`.
- Bộ số tự thêm lưu trong hồ sơ (`customSystems`) thay vì `data/systems.json`, và đi theo file xuất.
- App biết không có server khi `api/profile` trả 404 lúc mở, nên thấy một lỗi 404 trong console là bình thường.

Mọi đường dẫn trong app phải là tương đối, vì trang nằm dưới `/3C/`; có test giữ điều này.

## Việc cần người làm

Phần mềm đã có chỗ cho các việc này, nhưng dữ liệu phải đến từ người thật:

1. **Đánh cú mốc trên bàn thật.** Đánh các cặp số chuẩn, ghi điểm trúng rồi nhập ở `#calc` để bù theo bàn. Khoảng cách tâm nút tới mép băng không cần đo, vì chỉ làm số đánh đổi khoảng 0,2 điểm (`PHYSICS-V6.md`).
2. **Huấn luyện viên duyệt nội dung** ở `#admin`. Hiện chưa mục nào được duyệt.
3. **Huấn luyện viên gắn đáp án 104 thế luyện mắt** ở `#admin/dap-an`. Form giấu câu trả lời của app tới khi lưu, để tỷ lệ trùng ý không bị dẫn dắt. Điểm trúng có thể bỏ trống; khi đó thế chỉ chấm phần chọn bộ nếu khác bộ với app. Mốc cần đạt là app trùng ý từ 80%.
4. **Người học thử và huấn luyện viên cùng chấm tư thế** ở `#technique/tu-the`, mỗi người chấm riêng. Trang tự so từng mục; mốc cần đạt là lệch tối đa 1 mục mỗi bài.

## Giới hạn

- Mọi bài giáo trình và 5 bài ra cơ đều có video, tổng cộng 13 video. Kiểm ngày 26/12/2026, không phát được video trong môi trường kiểm tra nên kiểm qua thông tin YouTube:
  - Cả 13 còn tồn tại, có mã nhúng và khớp tên kênh. `mbNgH01jems` đã bị gỡ vì bản quyền nên bỏ đi.
  - Hai video ra cơ tiếng Hàn (`nGwrPrDN6Us`, `s73EfqmoAwI`): đọc lời thoại tự động, đúng chủ đề; 8 mốc lấy từ đó. Video thứ hai dạy cú nhanh nhưng ngắn, khác bài ở độ dài ra cơ, chú thích có ghi.
  - Năm video khớp mô tả của tác giả; 13 mốc của ba video trong số đó lấy nguyên từ mô tả.
  - Sáu video còn lại mới khớp theo tên. Huấn luyện viên nên xem trước khi dạy.
- Chạy `npm run check:videos` định kỳ để biết video nào bị gỡ. Lệnh này cần mạng tới YouTube.
- 1 EP tạm quy ước bằng một nấc ép phê trong app, chờ huấn luyện viên xác nhận.
- Bàn mô phỏng không phân biệt được các kiểu ra cơ, nên phần đó chỉ tự chấm bằng checklist.

## Kiểm chứng

- `npm test`: 241 test đạt, tăng từ 95. Lint, typecheck, formatter theo phạm vi cấu hình và build đều đạt.
- Trình duyệt Chromium ở bề ngang 1280 và 360 px, mỗi cỡ 25 bước: kéo bi và phím mũi tên ở máy tính, chạy thử mô phỏng, bù theo bàn, mở sang bàn 3D có tia và ba số, chọn bộ số, trọn 10 thế luyện mắt, học xong một bài, thang lực, so ba mức lực, checklist, duyệt nội dung, gắn đáp án, thêm video, thêm bộ số, xuất và nhập dữ liệu, tải lại trang. Không có lỗi console. Mọi trang không tràn ngang ở 360 px.
- Video tự quay: mở hai video cùng lúc, đổi tốc độ và tua từng nấc; không có yêu cầu mạng nào. Rời trang là video biến mất.
- Chọn bộ số cho 104 thế luyện mắt (02/01/2027, tám bộ trên bàn): bộ trong đáp án dựng sẵn nằm trong tối đa ba gợi ý ở 93/104 thế. 11 thế còn lại app gợi ý bộ khác cũng ghi điểm được. Đáp án này do cùng engine dựng, **không thay được** đáp án của huấn luyện viên. Mỗi thế mất khoảng 7–9 giây trên máy kiểm tra.
- Ảnh: `docs/qa/learning-*.jpg`.

Chưa kiểm trên điện thoại thật, và chưa phát thử được video YouTube ngay trong app.

## Lỗi cũ đã sửa kèm

- Nút "Lưu lượt bi" ở Đánh tự do bị chặn: form sổ tay nằm lồng trong form kết quả, trình duyệt gộp làm một và đòi điền tên thế bi.
- Nút chuyển tab trong Thư viện không chạy ở tab đầu tiên.
- Ô tìm kiếm ghi "bộ số, bài học" nhưng chỉ tìm thế bi; nay tìm cả ba, gõ không dấu cũng ra.

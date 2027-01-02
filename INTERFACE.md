# Giao diện: khung app, điện thoại và màn hình rộng

## Ý tưởng

Khung app là thành bàn. Thanh điều hướng là gỗ, có dải cao su xanh ở mép và mỗi mục là một nút trên băng; mục đang mở thì nút sáng vàng. Điện thoại: thanh nằm ở đáy như băng dài. Màn hình rộng: thanh đứng ở cạnh trái như băng ngắn.

## Điều hướng

Trước đây có 9 mục ngang hàng, trên điện thoại giấu sau nút ☰. Nay gom thành 6 nhóm, luôn nhìn thấy; trang con là hàng tab ở đầu trang.

| Nhóm | Trang con |
| --- | --- |
| Hôm nay | `#home` |
| Học | `#course`, `#learn`, `#technique`, `#library` |
| Bàn tập | `#ban`, `#practice`, `#quiz` |
| Cùng chơi | `#dau`, `#lop` (xem `ONLINE.md`) |
| Tính số | `#calc` |
| Tiến độ | `#analytics`, `#review`, `#profile` (và `#admin`) |

- Mọi địa chỉ cũ vẫn mở được.
- Bấm sang nhóm khác thì về đúng trang đang dở trong nhóm đó; bấm lại nhóm đang mở thì về trang đầu của nhóm.
- Đang ở trong phòng mà mở trang khác thì cạnh ô tìm có nút "Phòng AB2CD3" để quay lại.
- Tìm kiếm nằm trên hàng tab. Điện thoại chỉ hiện nút kính lúp, bấm vào mới mở ô nhập.

## Cách xếp

| Cỡ | Cách xếp |
| --- | --- |
| Dưới 1021px | Một cột, thanh điều hướng ở đáy, chừa vùng an toàn của điện thoại |
| Từ 1021px | Thanh ở cạnh trái, nội dung hai cột khi có bàn |
| Điện thoại xoay ngang (cao tới 520px) | Thanh ở cạnh trái, bàn bên trái, việc cần làm bên phải |

- Bàn 3D và Đánh tự do: nút Đánh và phần chỉnh cú luôn thấy khi mở trang, không phải cuộn. Trên điện thoại, bấm Đánh thì trang tự đưa bàn vào tầm nhìn.
- Hôm nay: một thế mẫu thật, đổi theo ngày, không lộ đáp án.
- Kỹ thuật: phần chấm nằm cạnh bài trên màn hình rộng. Bộ số: hiện 4 thế đầu, còn lại nằm trong "Xem thêm". Danh sách bộ số chia ba nhóm: tập được trên Bàn 3D (luôn mở), chỉ tính số và chưa kiểm chứng (gập lại). Trên điện thoại, chọn một bộ thì trang cuộn tới bài của bộ đó.

## Màu và chữ

- Biến màu khai báo ở `:root` trong `style.css`. Vàng chỉ dùng cho việc chính của trang và mục đang chọn. Ba màu số (xanh lá, vàng, hồng) giữ nguyên nghĩa: điểm đầu, điểm đánh, điểm trúng.
- Bàn 2D đổi từ nỉ xanh lá sang xanh dương cho khớp bàn 3D. Số trên bàn 2D có viền tối để đọc được trên cả nỉ lẫn gỗ.
- Font Be Vietnam Pro (giấy phép OFL, `ui/fonts/OFL.txt`), ba độ đậm, để sẵn trong app nên không gọi ra ngoài. Tổng 6 file, khoảng 110 KB; trình duyệt chỉ tải file cần dùng.

## File

| File | Việc |
| --- | --- |
| `ui/shell.mjs` | Nhóm trang, thanh điều hướng, hàng tab, ô tìm |
| `style.css` | Font, biến màu, khung, thành phần chung, các trang trong `app.js` |
| `ui/learning.css` | Các trang trong `ui/pages/` |
| `ui/game3d.css`, `ui/table3d.css` | Đánh tự do, Bàn 3D |
| `ui/online.css` | Phòng, thi đấu, lớp học, bảng ngắm |

`style.css` được viết lại, bỏ các lớp không còn trang nào dùng.

## Giới hạn

- Kiểm bằng Chrome giả lập điện thoại. Chưa thử trên iPhone và máy Android thật, chưa thử Safari và Firefox.
- Chỉ có giao diện tối.

## Kiểm chứng

- `tests/shell.test.mjs`, 9 test: trang nào cũng có chỗ trên thanh điều hướng, mỗi lúc sáng đúng một mục, thế hôm nay không lộ đáp án, mọi file font và CSS đều có.
- 29 trang trên 10 cỡ màn hình, từ 320×568 tới 1920×1080: không tràn ngang, không lỗi JavaScript.
- Đi hết luồng Bàn 3D, Đánh tự do (gợi ý, khóa cú, đánh, lưu sổ tay), Luyện mắt, giáo trình và tìm kiếm ở nhiều cỡ từ 360×640 tới 1920×1080 bằng bản 3D nhẹ. Bản WebGL kiểm hai trang bàn 3D ở 1366×768 (hiển thị, ngắt và phục hồi card đồ họa).
- Ảnh: `docs/qa/ui-home-desktop.jpg`, `docs/qa/ui-practice-desktop.jpg`, `docs/qa/ui-mobile.jpg`.

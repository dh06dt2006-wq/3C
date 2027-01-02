# Lớp học, thi đấu và đua bộ số

Nhóm **Cùng chơi** có hai trang: `#dau` (Thi đấu) và `#lop` (Lớp học).

## Có gì

| Kiểu | Cách chơi | Cần máy chủ |
| --- | --- | --- |
| Đấu với máy | Trận 3 băng, ba mức: Dễ, Vừa, Khó | Không |
| Trận 3 băng online | Một chọi một, cùng một bàn, chạm 5 tới 40 điểm, có thể giới hạn 40 hoặc 60 giây mỗi cú | Có |
| Đua bộ số | Hai người nhận cùng một thế, tính điểm đánh trong 30 tới 60 giây. Đúng được 2 điểm, cùng đúng thì người nhanh hơn thêm 1 | Có |
| Lớp học | Một thầy một trò, xem dưới đây | Có |

Trong lớp học:

- Hai máy thấy cùng một bàn. Ai **cầm bàn** thì người đó chọn bộ số, đổi thế, kéo bi, đánh; người kia xem. Thầy trao và lấy lại bàn lúc nào cũng được, trò bấm **Xin đánh**.
- Bàn **Bộ số** chính là trang Bàn 3D. Bàn **Bày tự do** để kéo bi bày thế bất kỳ và ngắm như trong trận.
- Cả hai vẽ được lên bàn: vẽ tay, kẻ mũi tên, giữ để chỉ. Thầy màu vàng, trò màu xanh. Đổi thế thì nét cũ tự xóa.
- Mỗi cú trò đánh được ghi lại: số trò chọn, số chuẩn, có điểm hay không.
- **Bật mic** để nói chuyện. Bật từng người, mặc định tắt. Dùng được cả trong phòng đấu.

Mời người kia bằng mã 6 chữ hoặc đường dẫn. Tải lại trang hay rớt mạng thì tự vào lại đúng chỗ. Đối thủ mất mạng quá 60 giây thì có nút nhận thắng.

## Ngắm và đường bi

Bảng ngắm của trận đấu và bàn Bày tự do (`ui/aim-board.mjs`):

- Chạm lên nỉ để ngắm tới đó. Kéo **bi mờ** để dời điểm chạm; chạm bi thì bi mờ đi chậm bằng 1/5 ngón tay, vì cả khoảng dày mỏng chỉ rộng hai bi.
- **Hình phóng to** vẽ chỗ chạm nhìn từ sau cơ. Kéo bi chủ sang trái phải để chọn độ dày; chạm băng thì kéo để trượt dọc băng. Nút ‹ › xoay cơ từng 0,1 độ, giữ thì nhanh dần. Phím trái phải cũng dùng được.
- Trên bàn: nét liền từ bi chủ tới điểm chạm, chấm vàng ở đúng chỗ hai bi chạm nhau, nét đứt là hướng nối tâm hai bi. Bi kia đi gần đúng hướng đó; engine còn tính ma sát giữa hai bi nên có thể lệch một chút.
- **Đường bi** chọn một trong ba: **Tắt**, **Theo bi** (đuôi ngắn bám sau bi đang chạy, bi dừng thì hết) và **Cả đường** (kèm số thứ tự băng, mờ đi khi tới lượt sau). Trận đấu mặc định Theo bi, bày tự do mặc định Cả đường; app nhớ lựa chọn (`trails` trong hồ sơ).

## Luật trận

Theo [luật UMB](https://www.llb.su/files/Carom_Rules.pdf) và [luật CEB](https://www.eurobillard.org/medias/sport-rules/sport-rules-2025-2026/b-eng.pdf); khoảng cách 18,25 cm của điểm bên đối chiếu thêm với [sơ đồ trên AzBilliards](https://forums.azbilliards.com/goto/post?id=2946860).

- Bày bi: bi đỏ ở điểm trên, bi đối thủ ở giữa vạch xuất phát, bi người mở màn ở điểm bên. Người mở màn cầm bi trắng. Cú mở màn phải chạm thẳng bi đỏ trước.
- Có điểm thì đánh tiếp. Người mở màn về đích trước thì người kia có một lượt từ thế mở màn để gỡ hòa.
- Bi người sắp đánh dính bi khác thì các bi dính được đặt lại: đỏ về điểm trên, bi người đánh về giữa vạch xuất phát, bi đối thủ về giữa bàn; điểm đang bị chiếm thì dùng điểm của bi chiếm nó.

App làm đơn giản hơn luật: ai mở màn do tung đồng xu chứ không đánh lấy quyền; bi dính luôn đặt lại, không cho chọn đánh ra khỏi bi; hết giờ thì mất lượt.

## Máy đánh ra sao

`physics/bot.mjs` nhẩm thử vài trăm cú bằng chính engine, giữ các cú có điểm, chọn cú chịu sai số tốt nhất rồi cho tay run: lệch hướng, lực và chỗ chọc bi. Nó không biết trước kết quả cú đã run. Đo trên các thế ngẫu nhiên nối tiếp: Dễ 0,14 điểm mỗi lượt (400 cú), Vừa 0,53 (260 cú), Khó khoảng 1,2 (60 cú, số này còn thô). Khó nghĩ khoảng 2 giây, lâu nhất đo được 6 giây.

## Kỹ thuật

- **Máy chủ** (`relay/`, hướng dẫn mở ở `relay/README.md`) không biết gì về bi-a. Nó giữ hai chỗ ngồi, chuyển tin, và giữ một tài liệu chung có số phiên bản: ghi theo bản cũ thì bị trả lại kèm bản mới. `relay/room.mjs` là lõi dùng chung cho Cloudflare (`relay/worker.mjs`) và cho `npm start` (`rooms.mjs`).
- **Luật nằm ở máy người chơi**, là các hàm thuần: `ui/match-model.mjs`, `ui/race-model.mjs`, `ui/lesson-model.mjs`. `RoomClient.update(run)` chạy `run` ngay trên máy mình; nếu máy kia ghi trước thì chạy lại trên bản mới. Vì vậy `run` phải tự kiểm điều kiện (đúng lượt, đúng vòng) và không được tung xúc xắc bên trong.
- **Chỉ gửi cú đánh, không gửi đường bi.** Engine chạy lại ra cùng kết quả, nên mỗi máy tự cho bi chạy. Hai máy tính lệch nhau thì báo và lấy kết quả của người đánh.
- Hướng ngắm, nét đang vẽ và con trỏ là tin chớp nhoáng (`relay`), mất thì thôi.
- Dữ liệu từ máy kia luôn qua `isMatch`, `isRace`, `isLesson` trước khi lên màn hình; chữ luôn qua `ctx.escape`.
- **Tiếng nói** (`ui/online/voice.mjs`) đi thẳng giữa hai máy bằng WebRTC, không qua máy chủ và không ghi lại. Nối thẳng nghĩa là hai máy biết địa chỉ mạng của nhau.
- Địa chỉ máy chủ: chạy bằng `npm start` thì dùng chính nó; trang tĩnh thì đọc `data/online.json`, không có thì dùng địa chỉ người dùng tự dán.

## Giới hạn

- Không có trọng tài: máy chủ tin hai người chơi. Người biết sửa code có thể gian lận, nên đừng dùng cho giải có thưởng.
- Bộ số tự thêm không dùng được trong phòng, vì máy kia không có.
- Vật lý vẫn là mô hình tập luyện của engine v6, chưa đo theo bàn thật. Điểm trung bình với máy không so được với ngoài đời.
- Tiếng nói cần mạng cho nối thẳng; mạng chặn thì phải thêm TURN (có tính tiền).
- Chưa thử trên điện thoại thật, Safari, Firefox, và chưa thử qua Internet thật giữa hai mạng khác nhau.

## Kiểm chứng

- `tests/rooms.test.mjs`: giữ chỗ, nối lại, hai máy ghi cùng lúc, mời ra, giới hạn tin, chạy thật qua WebSocket. `tests/online-models.test.mjs`: ngắm, luật trận, máy, đua, lớp, mọi thế của mọi bộ số gửi được sang máy kia. `tests/online-pages.test.mjs`: trang, thanh phòng, chữ lạ không chèn được HTML, hồ sơ.
- Hai trình duyệt Chrome (1366×768 và 390×844) chơi trọn một trận, một cuộc đua và một buổi học, có tải lại trang giữa chừng, xin thua, mời ra, đấu lại. Tiếng nói thử bằng mic giả lập: gói âm thanh đi cả hai chiều, tắt mở lại và tải lại trang vẫn nối được.
- Bản `dist/` chạy tĩnh cộng `relay/` chạy trong `wrangler dev`: mở lớp, mời bằng đường dẫn, trò đánh, nói chuyện, tải lại trang, đánh một cú trong trận. Chưa đưa lên Cloudflare thật.
- Lỗi tìm thấy khi thử và đã sửa: tung đồng xu trong hàm đổi trận làm hai máy cùng tưởng tới lượt mình; tên đối thủ chưa lọc HTML ở màn hình hết trận.
- Ảnh: `docs/qa/online-lop-thay.jpg`, `docs/qa/online-lop-tro.jpg`, `docs/qa/online-tran-ngam.jpg`, `docs/qa/online-tran-dien-thoai.jpg`, `docs/qa/online-dua.jpg`.

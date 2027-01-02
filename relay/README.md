# Máy chủ phòng của 3C Coach

Lớp học và thi đấu online cần một máy chủ nhỏ để hai máy tìm thấy nhau và giữ chung trạng thái bàn. Nó chạy trên Cloudflare Workers, gói miễn phí là đủ cho vài phòng cùng lúc. Phần còn lại của app vẫn là trang tĩnh trên GitHub Pages.

Đấu với máy và mọi phần tự tập không cần máy chủ này.

## Cách 1: bấm nút

Cần một tài khoản [Cloudflare](https://dash.cloudflare.com/sign-up) (miễn phí) và tài khoản GitHub.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/dh06dt2006-wq/3C/tree/main/relay)

Cloudflare chép thư mục này thành một kho mới trong GitHub của bạn rồi chạy nó. Giữ nguyên các ô đã điền sẵn, trừ khi trang của bạn nằm ở tên miền khác (xem phần Tên miền).

## Cách 2: dòng lệnh

```bash
cd relay
npm install
npx wrangler login     # mở trình duyệt để bạn đăng nhập Cloudflare
npx wrangler deploy
```

## Nối app với máy chủ

Chạy xong, Cloudflare cho một địa chỉ dạng `https://3c-phong.<tên>.workers.dev`. Mở địa chỉ đó phải thấy dòng "3C Coach: máy chủ phòng đang chạy."

- **Cho mọi người:** ghi địa chỉ vào `data/online.json` rồi đẩy lên `main`:

  ```json
  { "server": "https://3c-phong.<tên>.workers.dev" }
  ```

- **Chỉ để thử trên máy mình:** mở Lớp học hoặc Thi đấu, dán địa chỉ vào ô "Địa chỉ máy chủ". Đường dẫn mời khi đó mang theo địa chỉ này, nên người được mời không phải dán lại.

## Tên miền

Chỉ các trang ghi trong `ALLOWED_ORIGINS` (`wrangler.jsonc`) mới dùng được máy chủ. Mặc định là `https://dh06dt2006-wq.github.io` và `localhost:4173`. Đổi tên miền thì thêm vào đó, cách nhau bằng dấu phẩy, không có dấu `/` ở cuối, rồi chạy lại `npx wrangler deploy`.

## Tiếng nói qua mạng khó

Tiếng đi thẳng giữa hai máy, không qua máy chủ. Một số mạng (công ty, vài mạng di động) chặn đường này và app sẽ báo "Mạng của hai bên chặn đường tiếng". Muốn nói chuyện được cả lúc đó thì thêm TURN của Cloudflare, dịch vụ có tính tiền theo dung lượng:

1. Dashboard Cloudflare → Realtime → TURN Server → tạo khóa.
2. Lưu hai giá trị vào máy chủ:

   ```bash
   npx wrangler secret put TURN_KEY_ID
   npx wrangler secret put TURN_KEY_API_TOKEN
   ```

Đừng ghi hai giá trị này vào file trong kho.

## Giới hạn

- Gói miễn phí của Cloudflare có hạn mức yêu cầu mỗi ngày; vượt thì phòng ngừng tới hôm sau. Xem [hạn mức hiện tại](https://developers.cloudflare.com/durable-objects/platform/pricing/).
- Phòng có hai chỗ. Rớt mạng thì giữ chỗ 20 giây rồi người khác có mã mới vào được. Phòng trống 30 phút thì bị xóa. Không lưu gì lâu dài.

## Thử trên máy

`npx wrangler dev --port 8787` trong thư mục này, rồi dán `localhost:8787` vào app đang chạy ở `localhost:4173`. Khi chạy app bằng `npm start` thì không cần bước này: `server.mjs` đã kèm sẵn phòng (`rooms.mjs`), cùng một `room.mjs`.

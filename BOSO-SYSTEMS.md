# Bộ số: thang số, bộ giải và thế bi mẫu

## Hai bộ đang tính được

| | Bộ 50 | Plus System |
| --- | --- | --- |
| Công thức | điểm đầu − điểm đánh = điểm trúng | điểm đầu + điểm đánh = điểm trúng |
| Thứ tự băng | dài → ngắn → dài | ngắn → dài → dài |
| Ép phê | thuận, 2–3 EP | thuận, 2–3 EP |
| Vùng dễ chính xác | điểm đầu 35–50 | điểm đầu 1–5 |

Mỗi bộ ghi nguồn trong `sources`. Bốn bộ cũ không tìm được tài liệu xác nhận (0-3-6, hệ góc, hệ song song, hệ băng dài ngược) chuyển sang nhóm **Chưa kiểm chứng** và bỏ hết thế bi mẫu. "System 50" và "Corner 50" cũ mô tả sai Bộ 50 nên đã gộp vào `bo-50`; dấu trang và tiến độ của người học được chuyển theo (`RENAMED_SYSTEMS`).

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
- `corrections` là bảng sai số, nội suy giữa các mốc. `tolerance` quyết định "hợp", "gần đúng" hay "không theo bộ số".

## Bộ giải (`ui/boso-solver.mjs`)

`solveSystem({system, origin, arrival, orientation})` tìm tia đi qua bi chủ sao cho ba số thỏa công thức. Điểm đầu đọc từ **hướng cơ kéo dài về sau**, nên thay đổi theo điểm đánh; bộ giải quét rồi chia đôi tới khi khớp. Khi không có lời giải, hàm trả lý do bằng tiếng Việt.

Thứ tự bù: bảng sai số trước, rồi độ lệch riêng của bàn. Độ lệch của bàn là trung vị của ít nhất 5 cú mốc người học nhập ở trang Máy tính.

`solveBallFirst` (`physics/route.mjs`) dùng cho cú chạm bi trước: tìm độ dày để bi chủ rời bi đầu theo đúng tia. Điểm đầu tính tại **chỗ bi chủ lúc chạm bi**. Hàm quét 37 góc cắt, mỗi chỗ đổi dấu chia đôi thêm tối đa 8 lần.

## Thế bi mẫu

14 thế Bộ 50, 8 thế Plus System và 5 thế tự do do `scripts/generate-layouts.mjs` dựng. Test chạy lại từng thế và đòi: ghi điểm, đúng số băng, không đá bi, đúng thứ tự băng, đúng bên ép phê, số ghi trên thẻ khớp đường bi. Sai một điều là test đỏ.

## Trạng thái nội dung

- **Chưa kiểm chứng**: không có nguồn.
- **Có nguồn, chờ duyệt**: có tài liệu dẫn, chưa có huấn luyện viên xem.
- **Đã duyệt bởi …**: huấn luyện viên bấm duyệt ở `#admin`. Sửa nội dung thì dấu duyệt tự mất, vì dấu gắn với vân tay nội dung.

Hiện **chưa mục nào được duyệt**; test chặn việc nội dung trong repo tự nhận là đã duyệt.

## Sổ tay và chuỗi ngày tập

Sổ tay lưu thế bi kèm cả phiên bản vật lý, bi chạm trước, góc cắt và điểm ngắm. Trước đây phát lại bị mất ép phê; mục cũ không ghi phiên bản thì chạy bằng bản 5 như lúc lưu. Chuỗi ngày tập tính theo giờ trên máy, trước đây theo UTC nên tập trước 7 giờ sáng ở Việt Nam bị tính vào hôm trước.

## Giới hạn

Số liệu đến từ mô phỏng, xem [PHYSICS-V6.md](PHYSICS-V6.md). Bộ tự thêm qua form chỉ hỗ trợ công thức cộng hoặc trừ, một đoạn thang cho mỗi vai trò.

# Trợ lý chiến thuật cho mỗi thế bi

## Sử dụng

Mở Đánh tự do → Gợi ý cách đánh. Trợ lý tự phân tích sau khi thế bi ổn định, trả tối đa ba phương án với bi chạm trước, dày/mỏng, lực, ép phê, retro và trình tự băng. Áp dụng & xem đường bi đồng bộ cấu hình và đường dự đoán; không tự đánh. Mỗi phương án có sơ đồ vị trí cuối và thông số cú tiếp theo nếu tìm được.

## Cách phân tích

Tìm kiếm cục bộ có giới hạn, không gọi LLM/API và không gửi dữ liệu ra ngoài. Thử 1.440 cấu hình gồm hai bi mục tiêu, góc từ -71.8° đến +71.8°, các mức lực/spin và băng trước. Chỉ đưa vào danh sách cú đã dừng và engine xác nhận đủ hai bi với ít nhất ba băng bi chủ trước chạm bi thứ hai. Tinh chỉnh tối đa tám nhóm đường khác nhau để chọn ba phương án.

Chấm độ ổn định bằng bốn phép thử sai lệch nhỏ về lực/góc hoặc vị trí ngắm băng. Từ thế cuối của mỗi ứng viên, thử nhanh 20 cấu hình cú tiếp và kiểm tra thêm độ ổn định của cú tiếp tìm được. Xếp hạng cân bằng khả năng ghi điểm tiếp, độ ổn định hai cú, lực và khoảng cách tới băng. Điểm xếp hạng là heuristic, không phải xác suất hoặc chứng minh tối ưu.

Chạy trong Web Worker để giữ thao tác bàn độc lập. Có tiến độ, dừng phân tích, bộ nhớ đệm tối đa năm thế; đổi vị trí/loại bàn hủy kết quả cũ. Chặn áp dụng khi đang đánh, đã khóa cấu hình hoặc đang xem replay. Khi bi dừng ở thế mới, phân tích lại tự động. Không tìm được lời giải được báo đúng là chưa tìm thấy trong phạm vi tìm kiếm, không bịa phương án ghi điểm.

## Kiểm chứng

73 test đạt, gồm: phương án thực sự ghi điểm khi chạy lại bằng cấu hình UI; vị trí cuối khớp; cú tiếp bắt đầu từ đúng thế cuối và ghi điểm; không gợi ý cú trượt/chưa dừng; vị trí/loại bàn đổi khóa kết quả; chặn bi thiếu/chồng lấn/ngoài bàn. Lint, typecheck theo cấu hình, formatter và build đạt; graph build kiểm tra cả worker.

Browser: thế mặc định tìm 32 cú ghi điểm; áp dụng phương án lực 65, ép phê 4, đầu bi 3, góc -65°. Đánh thực tế trong app hiện Có điểm 3C, ba băng bi chủ, đủ hai bi. Thế cuối tự được phân tích lại, tìm 85 cú, phương án đầu có ổn định 4/4 trong mô phỏng. Không có error/warning. Thời gian tìm thử trên máy hiện tại khoảng hai giây cho thế mặc định, không phải cam kết hiệu năng trên mọi thiết bị.

## Giới hạn

Đây là trợ lý tìm kiếm bằng engine hiện tại, chưa có giải thích ngôn ngữ tự nhiên từ LLM. Chưa hiệu chuẩn bàn thực tế; không bảo đảm gợi ý thành công ngoài đời. Tìm kiếm hữu hạn có thể bỏ sót lời giải tốt hơn; cú tiếp mới thử nhanh 20 cấu hình, chưa duyệt toàn bộ chuỗi nhiều lượt. Chưa kiểm chứng hiệu năng/cảm ứng trên iPhone/iPad thật.

## Cập nhật theo engine bản 6

Cú tiếp nay thử 20 cấu hình ở lực 85 với ép phê trái và phải 3 nấc, thay cho lực 60 và 90 không ép phê. Trên 60 thế ngẫu nhiên, bộ thử mới tìm được cú tiếp ở 32 thế, bộ cũ 21 thế, cùng thời gian chạy.

`assertPlayableLayout` và `stability` được tách ra để bảng "Thế này dùng bộ nào?" dùng chung, xem [LEARNING.md](LEARNING.md). Trợ lý này vẫn xếp hạng theo khả năng ghi điểm, không gắn tên bộ số.

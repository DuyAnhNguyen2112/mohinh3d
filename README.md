# Máy móc chạy thế nào?

Website mô phỏng 3D nguyên lý hoạt động của phương tiện và máy móc. Người xem xoay mô hình, bấm vào từng bộ phận để đọc giải thích và kéo thanh thông số để thấy máy phản ứng.

Máy đầu tiên là Airbus A320neo, sơn theo chiếc VN-A514 của Vietnam Airlines. Hiện xem được toàn bộ bên ngoài, trỏ chuột vào 28 bộ phận để thấy tên kèm lời giải thích, và kéo tay ga để quay quạt động cơ. Phần bay thử và mổ xẻ bên trong chưa có.

## Chạy trên máy của bạn

Cần Node.js 22.12 trở lên.

```bash
npm install
```

```bash
npm run dev
```

## Số liệu

Kích thước chính lấy từ giấy chứng nhận của EASA. Đường cong và vị trí chi tiết đo từ ảnh chụp thật. Mỗi con số đều ghi nguồn và mức tin cậy: đã xác minh, ước tính hoặc giả định. Xem ở trang "Nguồn số liệu" trong web, hoặc file `src/machines/airliner/spec.ts`. Mô phỏng dùng công thức rút gọn để học, không dùng cho công việc kỹ thuật hay bay thật.

## Tên và logo

Đây là mô hình học tập, không thuộc và không liên kết với Airbus, Vietnam Airlines hay SkyTeam. Tên và logo trên máy bay thuộc về các hãng đó, chỉ dùng để mô tả đúng chiếc máy bay ngoài đời.

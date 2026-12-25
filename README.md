# Máy móc chạy thế nào?

Website mô phỏng 3D nguyên lý hoạt động của phương tiện và máy móc. Người xem xoay mô hình, bấm vào từng bộ phận để đọc giải thích và kéo thanh thông số để thấy máy phản ứng.

Máy đầu tiên là máy bay chở khách hai động cơ phản lực. Hiện xem được toàn bộ bên ngoài, có chú thích cho 28 bộ phận và quạt động cơ quay theo tay ga. Phần bay thử và mổ xẻ bên trong chưa có.

## Chạy trên máy của bạn

Cần Node.js 22.12 trở lên.

```bash
npm install
```

```bash
npm run dev
```

## Số liệu

Mỗi con số đều ghi nguồn và mức tin cậy: đã xác minh, ước tính hoặc giả định. Xem ở trang "Nguồn số liệu" trong web, hoặc file `src/machines/airliner/spec.ts`. Mô phỏng dùng công thức rút gọn để học, không dùng cho công việc kỹ thuật hay bay thật.

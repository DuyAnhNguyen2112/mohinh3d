# Máy móc chạy thế nào?

Website mô phỏng 3D nguyên lý hoạt động của phương tiện và máy móc. Người xem xoay mô hình, tháo rời máy để đọc giải thích từng bộ phận và kéo thanh thông số để thấy máy phản ứng.

Máy đầu tiên là Airbus A320neo, sơn theo chiếc VN-A514 của Vietnam Airlines. Trang máy bay có ba nơi:

- **Trong xưởng:** bấm "Tháo rời toàn bộ" rồi bấm vào từng bộ phận để phóng tới và đọc giải thích. Bấm vỏ động cơ thì nắp vỏ mở ra.
- **Hầm gió:** chỉnh tốc độ gió, độ cao, nhiệt độ, góc mũi, trọng tải, cánh tà, tấm cản và càng đáp, rồi xem lực nâng thay đổi. Vệt gió là hình minh họa tính theo dòng khí lý tưởng, không phải kết quả mô phỏng CFD.
- **Bay thử:** đẩy tay ga, đổ nhiên liệu, xếp khách và hàng, chọn độ cao; máy bay tự tăng tốc, leo hoặc hạ. Bốn mũi tên cho thấy lực nâng, trọng lượng, lực đẩy và lực cản. Mục "Cánh lái" cho xem cánh liệng, bánh lái độ cao và bánh lái hướng làm máy bay nghiêng, ngóc và quay thế nào. Thời gian tua nhanh 30 lần, có thể tắt.

## Chạy trên máy của bạn

Cần Node.js 22.12 trở lên.

```bash
npm install
```

```bash
npm run dev
```

## Số liệu

Kích thước chính lấy từ giấy chứng nhận của EASA. Đường cong và vị trí chi tiết đo từ ảnh chụp thật. Khối lượng rỗng, lực cản và mức tiêu hao nhiên liệu lấy từ bộ dữ liệu mở OpenAP của Đại học Kỹ thuật Delft. Mỗi con số đều ghi nguồn và mức tin cậy: đã xác minh, ước tính hoặc giả định. Xem ở trang "Nguồn số liệu" trong web, hoặc file `src/machines/airliner/spec.ts`. Mô phỏng dùng công thức rút gọn để học, không dùng cho công việc kỹ thuật hay bay thật.

## Tên và logo

Đây là mô hình học tập, không thuộc và không liên kết với Airbus, Vietnam Airlines hay SkyTeam. Tên và logo trên máy bay thuộc về các hãng đó, chỉ dùng để mô tả đúng chiếc máy bay ngoài đời.

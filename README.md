# Swipewise

Bộ công cụ cho TikTok và Douyin trên trình duyệt.

Tiện ích Manifest V3 cho Chrome, Edge và Brave (từ bản 116). Đặc tả gốc: [douyin_tiktok_all_in_one_extension_specification.md](douyin_tiktok_all_in_one_extension_specification.md).

## Cài đặt

```bash
npm install
npm run build
```

Mở `chrome://extensions`, bật **Developer mode**, chọn **Load unpacked** rồi chọn thư mục `dist`. Tải lại các tab TikTok và Douyin đang mở.

## Lệnh

| Lệnh | Việc |
| --- | --- |
| `npm run dev` | Build lại khi sửa mã. Sau đó bấm nút tải lại trong `chrome://extensions`. |
| `npm test` | Test logic thuần |
| `npx playwright install chromium` rồi `npm run test:e2e` | Nạp tiện ích vào Chromium và chạy trên trang mô phỏng |

## Phím tắt mặc định

| Phím | Việc |
| --- | --- |
| Shift + . / Shift + , / Shift + / | Tăng, giảm, đặt lại tốc độ |
| Shift + A | Tự chuyển video |
| Shift + P | Cửa sổ nổi (PiP) |
| Shift + C | Chế độ sạch |
| Shift + T | Dịch mô tả và bình luận |
| Shift + B | Lưu vào thư viện |
| Shift + D | Tải video |

Đổi phím trong trang Cài đặt.

## Cấu trúc

| Thư mục | Vai trò |
| --- | --- |
| `src/injected` | Chạy trong ngữ cảnh của trang: chống tự dừng, sao chép phản hồi API |
| `src/content` | Thanh công cụ, trình phát, dịch, lọc, tải, trang kênh |
| `src/content/site.ts` | Selector của hai trang. Khi trang đổi giao diện, sửa ở đây trước. |
| `src/background` | Gọi Google Dịch, tải dự phòng, mở side panel |
| `src/shared` | Logic thuần, có unit test. `extract.ts` đọc dữ liệu video. |
| `src/ui` | Popup, side panel, trang cài đặt (React, Tailwind) |

## Giới hạn

- Douyin bản web không công bố lượt xem. Kênh Douyin được phân tích theo lượt thích.
- Tự chuyển video cần tab đang hiển thị, vì trình duyệt ngừng cuộn trang ở tab ẩn. Video đang phát vẫn tiếp tục khi đổi tab.
- Dịch dùng endpoint công khai không chính thức của Google. Endpoint này có thể giới hạn lượt dùng.
- Chỉ đọc được video mà trang đã tải. Nút **Đọc toàn bộ kênh** cuộn trang để tải hết. Douyin yêu cầu đăng nhập để xem quá trang đầu.
- API của hai trang không có tài liệu và có thể đổi bất cứ lúc nào.

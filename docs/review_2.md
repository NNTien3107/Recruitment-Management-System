# Báo cáo rà soát lần 2

**Ngày kiểm tra:** 11/12/2026  
**Tài liệu đối chiếu:** [review.md](./review.md)  
**Trạng thái working tree:** sạch; không sửa mã nguồn

## Kết luận tổng quan

- **Đã khắc phục hoàn toàn:** 27/28 lỗi.
- **Chưa khắc phục hoàn toàn:** 1/28 lỗi.
- **Lỗi còn lại:** M8.

## Trạng thái theo mức ưu tiên

### Critical

| Mã | Trạng thái | Ghi chú |
|---|---|---|
| C1 | Đã khắc phục | `CreateJobDto` chỉ cho phép `DRAFT` hoặc `PENDING`; `UpdateJobDto` không cho phép đổi `status`; luồng gửi duyệt được tách riêng. |

### High

| Mã | Trạng thái | Ghi chú |
|---|---|---|
| H1 | Đã khắc phục | PATCH chỉ gửi `deadline` không còn tự động gán `status = DRAFT`. |
| H2 | Đã khắc phục | Trang chi tiết tin và trang tìm kiếm đã nối modal ứng tuyển và gọi API ứng tuyển. |
| H3 | Đã khắc phục | Nhà tuyển dụng không thể chuyển đơn sang `WITHDRAWN`; giao diện cũng không còn lựa chọn trạng thái này. |

### Medium

| Mã | Trạng thái | Ghi chú |
|---|---|---|
| M1 | Đã khắc phục | Rút đơn dùng khóa lạc quan theo trạng thái hiện tại và trả lỗi `409` khi xung đột. |
| M2 | Đã khắc phục | Có sự kiện `APPLICATION_WITHDRAWN`, thông báo được tạo trong transaction và bao gồm tên ứng viên. |
| M3 | Đã khắc phục | Các lịch phỏng vấn tương lai được hủy trong transaction khi đơn kết thúc. |
| M4 | Đã khắc phục | API công khai không trả email của Recruiter. |
| M5 | Đã khắc phục | Hạn nộp được xử lý theo ngày Việt Nam và không hết hạn từ 07:00 sáng ngày hạn. |
| M6 | Đã khắc phục | Trang ứng viên theo tin dùng danh sách tin của Recruiter, không bắt API khi Job ID chưa hợp lệ; trang quản lý tin điều hướng đến trang ứng viên. |
| M7 | Đã khắc phục | Cả lịch sử đơn của ứng viên và danh sách ứng viên theo tin đều có phân trang. |
| M8 | **Chưa khắc phục hoàn toàn** | Đổi vai trò đã có các ràng buộc chống tự hạ quyền, hạ Admin cuối cùng và đổi vai trò khi có dữ liệu liên kết. Tuy nhiên, endpoint tạo người dùng vẫn cho phép truyền `role: ADMIN`. |
| M9 | Đã khắc phục | Quan hệ `Application.job` dùng `Restrict`; script `--clean` chỉ xóa tin chưa có đơn và chặn chạy ở môi trường production. |

### Low

| Mã | Trạng thái | Ghi chú |
|---|---|---|
| L1 | Đã khắc phục | Timeline được đọc lại sau khi ghi lịch sử rút đơn. |
| L2 | Đã khắc phục | `fileKey` không được trả ra client trong dữ liệu CV và đơn ứng tuyển. |
| L3 | Đã khắc phục | Lỗi lưu/truy xuất file không lộ đường dẫn hoặc thông tin hệ điều hành cho client. |
| L4 | Đã khắc phục | Lỗi Prisma `P2003` được ánh xạ thành `409 Conflict`. |
| L5 | Đã khắc phục | CV mặc định được quản lý bằng transaction/khóa; tên CV được trim và kiểm tra rỗng. |
| L6 | Đã khắc phục | Duyệt/từ chối tin dùng điều kiện trạng thái trong cập nhật và xử lý xung đột `P2025`. |
| L7 | Đã khắc phục | Các tệp mã chết và các cơ chế header/token giả không còn trong frontend. |
| L8 | Đã khắc phục | `GuestOnlyRoute` chỉ chuyển về `from` nếu đường dẫn phù hợp với vai trò. |
| L9 | Đã khắc phục | Tìm kiếm lịch sử đơn dùng debounce và trạng thái `appliedKeyword`. |
| L10 | Đã khắc phục | Form sửa tin chỉ gửi các trường thay đổi; trường tùy chọn có thể được xóa bằng `null`. |
| L11 | Đã khắc phục | Email ánh xạ trạng thái enum sang nhãn tiếng Việt. |
| L12 | Đã khắc phục | Trang công ty chỉ liệt kê tin đã duyệt và còn hạn. |
| L13 | Đã khắc phục | Chỉ tài khoản `RECRUITER` được phép sở hữu công ty. |
| L14 | Đã khắc phục | DTO bổ sung giới hạn độ dài cho từ khóa, địa điểm, kỹ năng và kiểm tra hạn nộp ở tương lai. |
| L15 | Đã khắc phục | Dockerfile chạy `prisma migrate deploy` trước khi khởi động ứng dụng. |

## Kiểm tra thực thi

| Hạng mục | Kết quả |
|---|---|
| Backend test | **211/211 test đạt**, 20/20 suite |
| Frontend test | **42/42 test đạt**, 13/13 suite |
| Backend build | Đạt |
| Frontend build | Đạt |
| Git status | Sạch |

## Ghi chú kiểm tra

- Lần kiểm tra đầu tiên gặp Prisma Client cũ, khiến các enum và model mới không tồn tại. Đã chạy `prisma generate`; các lỗi sau đó biến mất.
- Build backend ban đầu thiếu package `nodemailer` dù đã khai báo trong manifest. Đã khôi phục dependency bằng `npm install`; build sau đó đạt.
- Các test liên quan trực tiếp đến lỗi đã rà đạt **157/157 test** trước khi chạy toàn bộ test.

## Hành động còn lại

Cần giới hạn vai trò khi tạo người dùng trong [create-user.dto.ts](./backend/src/users/dto/create-user.dto.ts) hoặc trong `UsersService.create`, sao cho endpoint quản trị không thể tự tạo tài khoản `ADMIN` ngoài quy trình được chấp thuận.

# Email thông báo tuyển dụng

`NotificationsModule` cung cấp `NotificationService` cho các module nghiệp vụ. Service lưu thông báo vào PostgreSQL. Tiến trình backend gửi email riêng qua SMTP, thử lại sau 30 giây và 2 phút khi gửi thất bại, rồi ghi log theo mã thông báo.

## Cấu hình Mailtrap

1. Trong thư mục `backend`, sao chép `.env.example` thành `.env` nếu chưa có và điền thông tin của Mailtrap Email Sandbox vào các biến `SMTP_*`.
2. Chạy `npm ci`, `npx prisma migrate deploy`, `npx prisma generate` và `npm run start:dev` từ thư mục `backend`.
3. Khi module nghiệp vụ gọi `notify`, kiểm tra email trong Mailtrap Sandbox và trường `emailSentAt` trong bảng `notifications`.

Nếu bỏ trống cấu hình SMTP, thông báo vẫn được lưu. Các thông báo đang chờ sẽ được gửi khi backend khởi động với SMTP đã bật. Với backend chạy bằng Docker, cung cấp các biến `SMTP_*` cho container backend để bật gửi email.

## Tích hợp vào module nghiệp vụ

Import `NotificationsModule` và inject `NotificationService`. Khi thay đổi trạng thái hoặc lịch phỏng vấn bằng transaction Prisma, gọi `notify` trong cùng transaction để thông báo chỉ xuất hiện sau khi transaction commit.

```ts
await notificationService.notify(
  candidateUserId,
  'APPLICATION_STATUS_CHANGED',
  {
    jobTitle,
    previousStatus,
    status,
  },
  tx,
);
```

`candidateUserId` là ID tài khoản `User`. Ba sự kiện lịch phỏng vấn `INTERVIEW_SCHEDULED`, `INTERVIEW_RESCHEDULED` và `INTERVIEW_CANCELLED` nhận payload gồm `jobTitle`, `scheduledAt` (ISO 8601 UTC, ví dụ `date.toISOString()`) và `location` (địa chỉ hoặc liên kết phỏng vấn). Mẫu email hiển thị thời gian UTC.

Khi Recruiter từ chối hồ sơ hoặc ứng viên rút đơn, hệ thống hủy các lịch tương lai còn hiệu lực và lưu thông báo hủy cho ứng viên trong cùng giao dịch. Khi ứng viên rút đơn, hệ thống lưu thêm sự kiện `APPLICATION_WITHDRAWN` với tên ứng viên và vị trí để gửi email cho Recruiter.

Khi tiến trình dừng sau lúc SMTP nhận email và trước lúc PostgreSQL ghi nhận đã gửi, lần chạy tiếp theo có thể gửi lại email đó.

## Email duyệt tin và trạng thái tin cậy

Người nhận là nhà tuyển dụng sở hữu công ty (`company.ownerId`). Các sự kiện này dùng chung hàng đợi email và không xuất hiện trong hộp thư ứng viên.

| Sự kiện | Khi nào gửi | Dữ liệu cần truyền |
| --- | --- | --- |
| `JOB_AUTO_APPROVED` | Tin được tự động duyệt khi gửi đăng | `jobId`, `jobTitle` |
| `JOB_HIDDEN_BY_REPORTS` | Tin chuyển từ công khai sang tạm ẩn để chờ xem xét báo cáo | `jobId`, `jobTitle` |
| `JOB_TAKEN_DOWN` | Quản trị viên gỡ tin | `jobId`, `jobTitle`, `reason` |
| `COMPANY_TRUST_GRANTED` | Công ty được cấp tin cậy tự động hoặc thủ công | `companyId`, `companyName` |
| `COMPANY_TRUST_REVOKED` | Công ty bị thu hồi tin cậy | `companyId`, `companyName`, có thể thêm `reason` |

Trong module báo cáo, chỉ gọi đoạn sau trong giao dịch thực sự chuyển tin sang tạm ẩn. Không gửi tên người báo cáo, nội dung báo cáo hay số lượt báo cáo.

```ts
await notificationService.notify(
  job.company.ownerId,
  'JOB_HIDDEN_BY_REPORTS',
  { jobId: job.id, jobTitle: job.title },
  tx,
);
```

Khi quản trị viên gỡ tin của công ty đang tin cậy, nhà tuyển dụng nhận hai email riêng về việc gỡ tin và thu hồi tin cậy. Nếu dùng lại `AdminService.executeTakedownInTransaction` để xử lý báo cáo, hàm này đã tạo các thông báo tương ứng.

Worker kiểm tra vai trò của tài khoản trước khi gửi. Nếu sai vai trò, worker ghi cảnh báo kèm mã thông báo, đặt `emailNextAttemptAt` về `null` và giữ `emailSentAt` là `null`. Cần kiểm tra người nhận trước khi xếp hàng lại.

### Kiểm tra

1. Từ thư mục `backend`, chạy `npx prisma generate` rồi `npm test -- --runInBand notifications`. Bộ test dùng dịch vụ gửi thư giả lập.
2. Với SMTP thử nghiệm và ngưỡng mặc định, duyệt thủ công ba tin của một công ty mới chưa có vi phạm. Sau tin thứ ba, kiểm tra thư cấp tin cậy. Gửi đăng tin thứ tư để kiểm tra thư tự động duyệt.
3. Gỡ tin thứ tư kèm lý do. Đối chiếu hai email với lý do đã nhập. Kiểm tra `emailSentAt` của từng dòng trong bảng `notifications`.
4. Khi tích hợp module báo cáo, dùng ba tài khoản ứng viên riêng biệt báo cáo cùng một tin còn hạn. Kiểm tra hai lượt đầu chưa có thư tạm ẩn và lượt thứ ba chỉ có một thư tạm ẩn gửi tới chủ công ty.

## Xem thông báo trong ứng dụng

Ứng viên mở **Thông báo** ở thanh điều hướng hoặc vào `/candidate/notifications`. Màn hình hiển thị thông báo đổi trạng thái hồ sơ và thông báo tạo, đổi, hủy lịch phỏng vấn từ mới đến cũ. Ngày giờ hiển thị theo múi giờ của trình duyệt.

`GET /api/candidate/notifications?page=1&pageSize=20` yêu cầu access token của ứng viên. API lấy danh tính từ phiên đăng nhập và trả danh sách kèm thông tin phân trang. Cấu hình SMTP chỉ ảnh hưởng đến gửi email. Thông báo đã lưu vẫn hiển thị trong ứng dụng khi SMTP tắt.

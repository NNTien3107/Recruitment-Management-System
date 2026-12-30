# Giảm tải duyệt tin cho Admin: Công ty tin cậy và Báo cáo tin vi phạm

Dự án: Recruitment Management System
Mục đích: trả lời góp ý của giảng viên "Admin phải duyệt từng tin một, có cách nào giảm khối lượng công việc không?"
Phạm vi tài liệu: giải thích ý tưởng, quy tắc nghiệp vụ, thay đổi dữ liệu, API, giao diện, phân công và kế hoạch 2 tuần cho **Giải pháp 1 (công ty tin cậy)** và **Giải pháp 5 (báo cáo tin vi phạm)**.

---

## 1. Vấn đề và hướng giải quyết

### 1.1 Hiện trạng
Mọi tin tuyển dụng đều đi qua luồng `DRAFT → PENDING → Admin duyệt → APPROVED/REJECTED` (UC14, UC23). Sửa nội dung quan trọng của tin đã duyệt cũng quay về `PENDING` (BR-08). Khối lượng việc của Admin tỷ lệ thuận với số tin được đăng và sửa.

### 1.2 Ý tưởng
Chuyển từ **duyệt trước mọi tin** sang **duyệt trước với công ty lạ, hậu kiểm với công ty đã chứng minh được**:

| Thành phần | Vai trò |
|---|---|
| Giải pháp 1: Công ty tin cậy | **Giảm tải.** Công ty đã có 3 tin sạch thì tin sau đó tự động `APPROVED`, Admin không phải duyệt. |
| Giải pháp 5: Báo cáo tin vi phạm | **Giữ an toàn.** Ứng viên báo cáo tin xấu sau khi tin lên. Đủ ngưỡng báo cáo thì tin tự ẩn và công ty mất tin cậy. |

Hai giải pháp phải đi cùng nhau. Chỉ làm (1) thì tin xấu của công ty tin cậy sẽ không ai phát hiện. (5) là "van an toàn" cho (1).

### 1.3 Các quyết định đã chốt
| Nội dung | Quyết định |
|---|---|
| Định nghĩa "tin sạch" | Tin do **Admin duyệt thủ công**, và công ty chưa từng có tin bị từ chối, bị gỡ hoặc bị báo cáo hợp lệ. |
| Ngưỡng tin cậy | **3 tin sạch**. |
| Ngưỡng tự ẩn tin | **3 người khác nhau** báo cáo cùng một tin thì tin về `PENDING` và công ty mất tin cậy. |
| Ai được báo cáo | **Candidate đã đăng nhập**, mỗi người báo cáo một tin tối đa một lần. |
| Công ty chưa tin cậy | Giữ nguyên quy trình hiện tại, Admin duyệt thủ công mọi tin. |

### 1.4 Các giả định tôi bổ sung (cần nhóm xác nhận)
Các điểm sau chưa được hỏi trực tiếp, tôi chọn mặc định đơn giản nhất. Có thể đổi nếu nhóm không đồng ý.
1. Công ty đã **mất tin cậy vì vi phạm** (tin bị từ chối, bị gỡ) thì **không tự lấy lại**, chỉ Admin bật tay lại.
2. Nếu tin chỉ bị **tự ẩn do báo cáo** mà Admin xem xong thấy báo cáo không đúng, Admin chọn "Bỏ qua báo cáo": tin trở lại `APPROVED` và công ty được tính lại tin cậy bình thường.
3. Admin tắt tin cậy bằng tay thì công ty bị **khóa tin cậy** (`trustLocked`), hệ thống không tự bật lại.
4. Công ty tin cậy sửa tin đã `APPROVED` thì **giữ nguyên `APPROVED`** (bỏ qua BR-08), có ghi audit log.
5. Tin bị Admin từ chối ngay lần đầu (kể cả lỗi nhẹ như thiếu thông tin) cũng tính là vi phạm. Công ty đó cần Admin bật tay mới thành tin cậy. Đây là hạn chế đã biết, xem mục 9.

---

## 2. Quy tắc nghiệp vụ mới

| Mã | Quy tắc | Thực hiện ở |
|---|---|---|
| **BR-09** | Tin của công ty tin cậy (`isTrusted = true`) khi gửi duyệt (hoặc sửa nội dung quan trọng) sẽ tự động ở trạng thái `APPROVED`, ghi `approvalSource = AUTO_TRUSTED`. Công ty chưa tin cậy vẫn vào `PENDING`. | `JobsService` (tạo/sửa/gửi duyệt) |
| **BR-10** | Khi một tin `APPROVED` có từ 3 người báo cáo khác nhau (báo cáo `OPEN`), tin tự quay về `PENDING`, `approvedAt = null`, và công ty mất `isTrusted`. | `JobReportsService.create` (trong một transaction) |
| **BR-11** | Công ty trở thành tin cậy khi có ít nhất 3 tin sạch, `violationCount = 0` và chưa bị Admin khóa tin cậy. Việc kiểm tra chạy sau mỗi lần Admin duyệt tin. | `TrustService.evaluate(companyId)` |

Hằng số cấu hình (đặt trong `ConfigModule`, không hard-code):
- `TRUST_CLEAN_JOB_THRESHOLD = 3`
- `REPORT_AUTO_HIDE_THRESHOLD = 3`

### Định nghĩa "tin sạch" chính xác
Một tin được tính là sạch khi thỏa cả hai điều kiện:
- `approvalSource = ADMIN` (Admin duyệt tay, không tính tin tự động duyệt) và `status` là `APPROVED` hoặc `CLOSED`.
- Công ty có `violationCount = 0`.

Số tin sạch được **đếm bằng truy vấn** (`count`) trên bảng `jobs`, không lưu bộ đếm riêng, để tránh lệch số khi tin sửa nhiều lần. Một tin sửa rồi duyệt lại chỉ được tính một lần.

`violationCount` của công ty tăng thêm 1 mỗi khi:
- Admin từ chối một tin (UC23 reject).
- Admin gỡ một tin đã duyệt (`takedown`).
- Admin xử lý báo cáo theo hướng "gỡ tin".

---

## 3. Vòng đời công ty và tin

### 3.1 Vòng đời "tin cậy" của công ty

```mermaid
stateDiagram-v2
    [*] --> ChuaTinCay: Công ty tạo mới
    ChuaTinCay --> TinCay: Đủ 3 tin sạch (BR-11)
    ChuaTinCay --> TinCay: Admin bật tay
    TinCay --> ChuaTinCay: Đủ 3 báo cáo, tin tự ẩn (BR-10)
    TinCay --> ChuaTinCay: Admin gỡ tin hoặc từ chối tin
    TinCay --> KhoaTinCay: Admin tắt tin cậy bằng tay
    ChuaTinCay --> TinCay: Admin bỏ qua báo cáo, tính lại đủ điều kiện
    KhoaTinCay --> TinCay: Admin bật tay lại
```

### 3.2 Trạng thái tin `JobStatus` (các chuyển trạng thái mới in đậm)

| Từ | Sang | Điều kiện / Tác nhân |
|---|---|---|
| `DRAFT` | `PENDING` | Recruiter gửi duyệt, công ty chưa tin cậy |
| `DRAFT` | **`APPROVED`** | Recruiter gửi duyệt, công ty tin cậy (BR-09, `AUTO_TRUSTED`) |
| `PENDING` | `APPROVED` / `REJECTED` | Admin duyệt hoặc từ chối (UC23, như cũ) |
| `REJECTED` | `PENDING` / **`APPROVED`** | Recruiter sửa và gửi lại (tự động duyệt nếu công ty tin cậy) |
| `APPROVED` | `PENDING` | Sửa nội dung quan trọng, công ty chưa tin cậy (BR-08, như cũ) |
| `APPROVED` | **`PENDING`** | Đủ 3 người báo cáo (BR-10), tin ẩn khỏi trang công khai |
| **`PENDING`** | **`APPROVED`** | Admin "Bỏ qua báo cáo" khi tin bị tự ẩn do báo cáo |
| **`APPROVED`** / **`PENDING`** | **`REJECTED`** | Admin gỡ tin (`takedown`), kèm lý do |
| `APPROVED` | `CLOSED` | Recruiter đóng tin (UC15, như cũ) |

Lưu ý: tin ở trạng thái `PENDING` luôn bị ẩn khỏi trang tìm kiếm công khai (chỉ `APPROVED` mới hiển thị, như hiện tại), nên cơ chế tự ẩn không cần thêm điều kiện lọc nào.

---

## 4. Giải pháp 1: Công ty tin cậy, hướng làm chi tiết

### 4.1 Luồng khi Recruiter gửi tin
1. Recruiter tạo tin với trạng thái gửi duyệt, hoặc sửa tin (UC14).
2. `JobsService` kiểm tra `company.isTrusted`:
   - **Đúng** → đặt `status = APPROVED`, `approvedAt = now`, `approvalSource = AUTO_TRUSTED`, ghi audit log, gửi thông báo cho Recruiter.
   - **Sai** → đặt `status = PENDING` như cũ.
3. Khi công ty tin cậy sửa một tin đang `APPROVED` ở các trường quan trọng: giữ nguyên `APPROVED`, không đổi `approvalSource`, ghi audit log nội dung thay đổi (giả định 4).

### 4.2 Luồng cấp tin cậy tự động (BR-11)
1. Admin duyệt một tin (UC23 approve): `AdminService.approveJob` đặt `approvalSource = ADMIN`.
2. Ngay sau đó gọi `TrustService.evaluate(companyId)`:
   - Bỏ qua nếu công ty đã `isTrusted` hoặc `trustLocked = true`.
   - Đếm số tin sạch của công ty.
   - Nếu `>= 3` và `violationCount = 0` → đặt `isTrusted = true`, `trustedAt = now`, gửi thông báo `COMPANY_TRUST_GRANTED` cho Recruiter.
3. Toàn bộ bước 1 và 2 nằm trong một `$transaction` để số liệu nhất quán.

### 4.3 Thu hồi tin cậy
| Tình huống | Kết quả |
|---|---|
| Admin từ chối một tin (UC23 reject) | `violationCount + 1`, `isTrusted = false` |
| Admin gỡ tin đã duyệt (`takedown`) | `violationCount + 1`, `isTrusted = false`, tin về `REJECTED` |
| Tin đủ 3 báo cáo (BR-10) | `isTrusted = false` (chưa tăng `violationCount` cho đến khi Admin xác nhận vi phạm) |
| Admin tắt tin cậy bằng tay | `isTrusted = false`, `trustLocked = true` |

Muốn lấy lại tin cậy: Admin gọi endpoint `trust` (đặt `isTrusted = true`, `trustLocked = false`). Công ty có `violationCount > 0` không bao giờ tự lấy lại.

---

## 5. Giải pháp 5: Báo cáo tin vi phạm, hướng làm chi tiết

### 5.1 Luồng ứng viên báo cáo
1. Candidate đã đăng nhập mở trang chi tiết tin (`/jobs/:id`), bấm "Báo cáo tin".
2. Chọn lý do (`SCAM`, `MISLEADING`, `DUPLICATE`, `INAPPROPRIATE`, `OTHER`) và nhập mô tả tùy chọn. Gửi `POST /api/jobs/:id/report`.
3. `JobReportsService.create` kiểm tra:
   - Tin tồn tại, đang `APPROVED`, chưa xóa mềm, còn hạn (chỉ báo cáo được tin đang hiển thị công khai).
   - Ứng viên chưa báo cáo tin này (ràng buộc `@@unique([jobId, reporterId])`, lỗi trùng trả `409`).
4. Trong một `$transaction`: tạo báo cáo `OPEN`, đếm số người báo cáo khác nhau của tin (`OPEN`). Nếu `>= 3` thì thực hiện **BR-10**:
   - `job.status = PENDING`, `approvedAt = null`, `hiddenByReportsAt = now`.
   - `company.isTrusted = false`.
   - Gửi thông báo cho Recruiter (`JOB_HIDDEN_BY_REPORTS`).
5. Trả về `201`. Không tiết lộ cho ứng viên số báo cáo hiện có.

### 5.2 Luồng Admin xử lý
Admin xem hàng đợi báo cáo, gom theo tin (mỗi dòng là một tin, kèm số người báo cáo, các lý do, tin đã bị tự ẩn hay chưa). Với mỗi tin có hai hành động:

| Hành động | Tác động |
|---|---|
| **Gỡ tin** (`TAKEDOWN`, bắt buộc có lý do) | Tin về `REJECTED` kèm `rejectReason`; mọi báo cáo `OPEN` của tin chuyển `RESOLVED`; `violationCount + 1`; `isTrusted = false`; thông báo cho Recruiter (`JOB_TAKEN_DOWN`). |
| **Bỏ qua báo cáo** (`DISMISS`) | Mọi báo cáo `OPEN` chuyển `DISMISSED`; nếu tin đang bị tự ẩn (`hiddenByReportsAt` khác `null`) thì trả về `APPROVED`, xóa `hiddenByReportsAt`; chạy lại `TrustService.evaluate` để công ty có thể được tính tin cậy lại. |

### 5.3 Phòng chống lạm dụng
- Chỉ Candidate đã đăng nhập, mỗi người một báo cáo trên một tin.
- Rate limit `POST /api/jobs/:id/report` (ví dụ 10 lần/giờ/người) bằng `ThrottlerGuard` đã có sẵn.
- Ngưỡng 3 người khác nhau, và hậu quả chỉ là tin quay về `PENDING` (không bị từ chối ngay), nên báo cáo ác ý không làm hại công ty vĩnh viễn: Admin vẫn là người quyết định cuối.
- Hạn chế đã biết: một người đã báo cáo tin nào thì không thể báo cáo lại tin đó, kể cả khi báo cáo cũ đã được xử lý.

---

## 6. Thay đổi dữ liệu (`schema.prisma`)

```prisma
enum ApprovalSource {
  ADMIN
  AUTO_TRUSTED
}

enum ReportReason {
  SCAM
  MISLEADING
  DUPLICATE
  INAPPROPRIATE
  OTHER
}

enum ReportStatus {
  OPEN
  RESOLVED
  DISMISSED
}

model Company {
  // ... các cột hiện có
  isTrusted      Boolean   @default(false)
  trustedAt      DateTime?
  trustLocked    Boolean   @default(false)  // Admin tắt tin cậy bằng tay
  violationCount Int       @default(0)
}

model Job {
  // ... các cột hiện có
  approvalSource    ApprovalSource?  // null khi chưa từng được duyệt
  hiddenByReportsAt DateTime?        // khác null = đang bị tự ẩn do báo cáo
  reports           JobReport[]
}

model JobReport {
  id           String       @id @default(uuid())
  jobId        String
  reporterId   String
  reason       ReportReason
  description  String?
  status       ReportStatus @default(OPEN)
  resolvedById String?
  resolvedAt   DateTime?
  createdAt    DateTime     @default(now())

  job        Job   @relation(fields: [jobId], references: [id], onDelete: Restrict)
  reporter   User  @relation("ReportReporter", fields: [reporterId], references: [id], onDelete: Restrict)
  resolvedBy User? @relation("ReportResolver", fields: [resolvedById], references: [id], onDelete: Restrict)

  @@unique([jobId, reporterId])
  @@index([jobId, status])
  @@index([status, createdAt])
  @@map("job_reports")
}
```

Thêm vào enum `NotificationType`:
`JOB_AUTO_APPROVED`, `JOB_HIDDEN_BY_REPORTS`, `JOB_TAKEN_DOWN`, `COMPANY_TRUST_GRANTED`, `COMPANY_TRUST_REVOKED`.

Ghi chú migration:
- Gộp **toàn bộ** giá trị enum mới (kể cả `NotificationType`) vào **một** migration, chốt ngay từ đầu tuần 1, vì thêm giá trị enum trong PostgreSQL cần cẩn thận khi có migration sau chạy tiếp.
- Backfill: các tin đang `APPROVED` hoặc `CLOSED` đã từng được duyệt trước đây gán `approvalSource = ADMIN`. Nếu không backfill, các công ty cũ sẽ không bao giờ đủ "3 tin sạch".
- Cần cập nhật `renderNotificationEmail` để có nội dung email tiếng Việt cho 5 loại thông báo mới.
- ERD thêm bảng `job_reports`, tổng cộng **12 bảng** (gồm cả `audit_logs`): `jobs 1—N job_reports`, `users 1—N job_reports` (người báo cáo), `users 1—N job_reports` (người xử lý).

---

## 7. API

| Method và Path | Phân quyền | Mô tả |
|---|---|---|
| `POST /api/jobs/:id/report` | `@Auth(CANDIDATE)`, rate limit | Báo cáo tin vi phạm (`reason`, `description?`). Có thể kích hoạt BR-10. |
| `GET /api/admin/reports` | `@Auth(ADMIN)` | Danh sách tin có báo cáo, gom theo tin. Lọc `status` (mặc định `OPEN`), phân trang. |
| `POST /api/admin/jobs/:id/reports/resolve` | `@Auth(ADMIN)` | Xử lý báo cáo của một tin. Body: `action` (`TAKEDOWN` hoặc `DISMISS`), `reason` (bắt buộc khi `TAKEDOWN`, 5–500 ký tự). |
| `PATCH /api/admin/jobs/:id/takedown` | `@Auth(ADMIN)` | Gỡ tin đã duyệt (hoặc đang bị tự ẩn) thành `REJECTED`, kèm `reason`. |
| `GET /api/admin/companies` | `@Auth(ADMIN)` | Danh sách công ty, lọc `isTrusted`, hiển thị `violationCount`, số tin sạch. |
| `PATCH /api/admin/companies/:id/trust` | `@Auth(ADMIN)` | Bật tin cậy bằng tay (`isTrusted = true`, `trustLocked = false`). |
| `PATCH /api/admin/companies/:id/untrust` | `@Auth(ADMIN)` | Tắt tin cậy bằng tay (`isTrusted = false`, `trustLocked = true`). |

Thay đổi ở endpoint hiện có:
- `POST /api/jobs`, `PATCH /api/jobs/:id`, `PATCH /api/jobs/:id/submit` (UC14): thêm nhánh BR-09.
- `PATCH /api/admin/jobs/:id/approve` (UC23): đặt `approvalSource = ADMIN`, gọi `TrustService.evaluate`.
- `PATCH /api/admin/jobs/:id/reject` (UC23): tăng `violationCount`, đặt `isTrusted = false`.
- `GET /api/admin/jobs`: trả thêm `approvalSource`, `hiddenByReportsAt`, số báo cáo `OPEN`.

Các endpoint `takedown` và `resolve (TAKEDOWN)` dùng chung một hàm service nội bộ để tránh lặp logic.

---

## 8. Giao diện (Frontend)

| Màn hình | Thay đổi |
|---|---|
| Chi tiết việc làm `/jobs/:id` | Nút "Báo cáo tin" (chỉ hiện với Candidate đã đăng nhập), modal chọn lý do và mô tả (React Hook Form + Zod). Báo cáo xong hiện thông báo cảm ơn, nút chuyển thành "Đã báo cáo". |
| Recruiter `/recruiter/jobs` | Hiển thị nhãn trạng thái rõ ràng: "Đã tự động duyệt" (công ty tin cậy), "Đang chờ duyệt", "Bị ẩn do báo cáo", "Bị gỡ: lý do". Công ty chưa tin cậy thấy dòng giải thích "Tin sẽ được Admin duyệt trước khi hiển thị". |
| Admin `/admin/jobs` | Cột `approvalSource` (Admin / Tự động), huy hiệu "Bị tự ẩn do báo cáo", nút "Gỡ tin" ở tin đã duyệt. |
| Admin `/admin/reports` (mới) | Danh sách tin bị báo cáo, mở chi tiết xem từng lý do, hai nút "Gỡ tin" và "Bỏ qua báo cáo". |
| Admin `/admin/companies` (mới) | Danh sách công ty, huy hiệu "Tin cậy", số tin sạch, `violationCount`, nút Bật/Tắt tin cậy. |

---

## 9. Hạn chế đã biết và cách trả lời

| Hạn chế | Giải thích hoặc cách giảm |
|---|---|
| Công ty mới vẫn phải duyệt 3 tin đầu bằng tay | Có chủ đích: an toàn trước với công ty lạ. Admin nhẹ dần theo thời gian vì phần lớn tin đến từ một số ít công ty đăng thường xuyên. |
| Tin xấu của công ty tin cậy có thể lên trang trước khi bị báo cáo | Ngưỡng tin cậy khá chặt (3 tin sạch, không vi phạm), Admin gỡ tin ngay được, báo cáo 3 người là tự ẩn. |
| Công ty có tin bị từ chối vì lỗi nhẹ không tự thành tin cậy | Admin bật tay được. Nếu còn thời gian, có thể đổi sang chỉ tính vi phạm với lý do nghiêm trọng (hướng phát triển). |
| Báo cáo có thể bị lạm dụng | Chỉ Candidate đăng nhập, một người một báo cáo, ngưỡng 3 người, hậu quả chỉ là xem xét lại, Admin quyết định cuối. |
| Không phát hiện tin xấu của công ty chưa ai báo cáo | Hướng phát triển: kiểm tra tự động bằng luật (từ khóa lừa đảo, số điện thoại trong mô tả...) để xếp ưu tiên hàng đợi Admin. |

**Câu trả lời ngắn cho giảng viên:** "Nhóm chuyển từ duyệt thủ công mọi tin sang duyệt theo mức độ tin cậy. Công ty có 3 tin sạch được tự động duyệt các tin sau, ứng viên có thể báo cáo tin vi phạm, đủ 3 báo cáo thì tin tự ẩn và công ty mất tin cậy. Admin chỉ duyệt tin của công ty mới và xử lý tin bị báo cáo."

---

## 10. Tác động lên tài liệu hiện có

- **Business Rules:** thêm BR-09, BR-10, BR-11 (mục 2).
- **Use case:**
  - Sửa UC14 (thêm luồng tự động duyệt cho công ty tin cậy) và UC23 (approve đặt `approvalSource`, reject tăng `violationCount`, thêm luồng gỡ tin).
  - Thêm **UC28: Báo cáo tin vi phạm** (Candidate) và **UC29: Xử lý báo cáo, gỡ tin và quản lý công ty tin cậy** (Admin). Ghi rõ đây là phần mở rộng thêm ngoài 27 use case ban đầu.
- **Biểu đồ:** state diagram `JobStatus` (mục 3.2), sequence diagram UC14/UC23 (thêm nhánh tự động duyệt), thêm sequence diagram "Báo cáo tin và tự ẩn" (UC28), ERD thêm `job_reports`.
- **Bảng endpoint:** thêm các dòng ở mục 7.

---

## 11. Phân công (theo module hiện tại)

| Người | Việc | Ngày |
|---|---|---|
| **Nam** (Jobs, Admin) | Migration (gộp mọi enum mới), `TrustService`, nhánh BR-09 trong `JobsService`, sửa `approve`/`reject`, endpoint `takedown`, `trust`, `untrust`, trang Admin Jobs và Companies | 1–6 |
| **Oanh** (Candidate) | Module `job-reports` (`POST /api/jobs/:id/report`, BR-10), `GET /api/admin/reports`, `resolve`, nút Báo cáo ở trang chi tiết, trang Admin Reports | 3–8 |
| **Thành** (Notification) | 5 loại `NotificationType` mới và template email, kiểm tra worker gửi đúng | 5–8 |
| **Tiến** (Auth, hạ tầng) | Audit log cho tự động duyệt, gỡ tin, thay đổi tin cậy; rate limit endpoint báo cáo; test phân quyền chéo các endpoint mới | 6–10 |
| **Cả nhóm** | Test BR-09/10/11, cập nhật tài liệu và biểu đồ, demo | 10–14 |

### Mốc thời gian 14 ngày
- **Ngày 1–2:** chốt tài liệu này, chốt schema, chạy migration và backfill. Ai cũng cần schema sớm nên đây là mốc chặn.
- **Ngày 3–8:** làm song song theo bảng phân công. Nam xong `TrustService` trước ngày 4 để Oanh dùng cho BR-10.
- **Ngày 9–10:** ghép giao diện, chạy thử toàn luồng.
- **Ngày 11–12:** viết test, sửa lỗi, đo lại hiệu năng tìm kiếm (không được chậm hơn 500 ms).
- **Ngày 13–14:** cập nhật tài liệu, chuẩn bị kịch bản demo.

### Nếu trễ tiến độ (thứ tự cắt giảm)
1. Bỏ trang `/admin/companies`, chỉ giữ endpoint `trust`/`untrust` (test bằng Swagger).
2. Rút (5) xuống bản tối thiểu: chỉ lưu báo cáo và cho Admin xem danh sách, bỏ cơ chế tự ẩn (BR-10).
3. Không cắt: BR-09, BR-11, endpoint `takedown` (vì tự động duyệt cần có đường thu hồi).

---

## 12. Kế hoạch kiểm thử

Mỗi quy tắc cần ít nhất các test sau (Jest + Supertest).

**BR-09 (tự động duyệt)**
- Công ty tin cậy gửi tin → `APPROVED`, `approvalSource = AUTO_TRUSTED`, `approvedAt` có giá trị.
- Công ty chưa tin cậy gửi tin → `PENDING`.
- Công ty tin cậy sửa tin `APPROVED` ở trường quan trọng → vẫn `APPROVED`.
- Công ty chưa tin cậy sửa tin `APPROVED` → về `PENDING` (BR-08 không bị phá).

**BR-11 (cấp tin cậy)**
- Admin duyệt tin thứ 1, 2 → chưa tin cậy; tin thứ 3 → `isTrusted = true`.
- Tin tự động duyệt không được tính vào 3 tin sạch.
- Công ty có `violationCount > 0` → không tự thành tin cậy dù đủ 3 tin.
- Công ty có `trustLocked = true` → không tự thành tin cậy.
- Một tin sửa và duyệt lại nhiều lần chỉ tính một lần.

**BR-10 (báo cáo)**
- 2 báo cáo → tin vẫn `APPROVED`; báo cáo thứ 3 từ người khác → tin `PENDING`, công ty mất tin cậy.
- Cùng một người báo cáo hai lần → `409`.
- Không phải Candidate (Guest, Recruiter, Admin) → `401`/`403`.
- Báo cáo tin `PENDING`, `CLOSED`, đã xóa mềm hoặc hết hạn → từ chối.
- Hai báo cáo thứ 3 gửi đồng thời → tin chỉ chuyển `PENDING` một lần, không lỗi.

**Admin xử lý**
- `TAKEDOWN` → tin `REJECTED`, `rejectReason` được lưu, `violationCount + 1`, báo cáo chuyển `RESOLVED`.
- `DISMISS` trên tin bị tự ẩn → tin trở lại `APPROVED`, công ty được tính lại tin cậy.
- `untrust` → `trustLocked = true`, công ty không tự lấy lại.
- Phân quyền: các endpoint `/admin/...` mới bị chặn với Recruiter và Candidate.

---

## 13. Hướng phát triển (nói với giảng viên, không làm trong 2 tuần)
- Kiểm tra tự động bằng luật (từ khóa lừa đảo, liên hệ ngoài nền tảng) để xếp ưu tiên hàng đợi Admin.
- Duyệt hoặc từ chối hàng loạt, mẫu lý do từ chối có sẵn.
- Tính vi phạm theo mức độ thay vì mọi lần từ chối đều như nhau.
- Hạn chế tin cậy theo thời gian (hết hạn sau 6 tháng nếu không có tin mới).

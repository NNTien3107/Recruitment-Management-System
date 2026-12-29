# Kịch bản Demo: Công ty tin cậy & Báo cáo tin vi phạm

Tài liệu hướng dẫn trình bày và thao tác trực tiếp trên giao diện cho **Giải pháp 1 (Công ty tin cậy)** và **Giải pháp 5 (Báo cáo tin vi phạm)**.

---

## 1. Thông điệp mở đầu (trả lời góp ý giảng viên)
> "Để giải quyết việc Admin phải duyệt từng tin một, nhóm chuyển từ **duyệt trước mọi tin** sang **duyệt trước với công ty mới, hậu kiểm với công ty tin cậy**. Công ty có đủ 3 tin sạch được tự động duyệt các tin tiếp theo; ứng viên có thể báo cáo tin vi phạm và đủ 3 báo cáo khác nhau thì tin tự ẩn, công ty mất tin cậy để Admin kiểm tra lại."

---

## 2. Chuẩn bị trước buổi demo

### 2.1 Khởi động hệ thống
1. Bật PostgreSQL và ứng dụng (qua `docker compose up -d` hoặc chạy local `backend` ở port `3000` và `frontend` ở port `5173`).
2. Đảm bảo database đã chạy migration mới nhất (`npx prisma migrate deploy` trong thư mục `backend`; container backend tự chạy lệnh này khi khởi động).
3. *(Tùy chọn)* Cấu hình Mailtrap SMTP trong `.env` để trình diễn các email gửi cho Recruiter (`COMPANY_TRUST_GRANTED`, `JOB_AUTO_APPROVED`, `JOB_HIDDEN_BY_REPORTS`, `JOB_REJECTED`, `JOB_TAKEN_DOWN`, `COMPANY_TRUST_REVOKED`). Lưu ý các thông báo này gửi qua **email**, không hiển thị trong hộp thư in-app của Candidate.

### 2.2 Tài khoản cần chuẩn bị sẵn
- **1 tài khoản Admin** (duyệt tin, xử lý báo cáo, quản lý công ty & audit log).
- **1 tài khoản Recruiter** (đã có thông tin công ty, hiện có sẵn **2 tin sạch** đã được Admin duyệt — `APPROVED` hoặc `CLOSED` — và **1 tin đang ở trạng thái `PENDING`** chưa duyệt).
- **3 tài khoản Candidate** (`candidate1`, `candidate2`, `candidate3`) để thao tác báo cáo tin đủ ngưỡng 3 người khác nhau.

---

## 3. Trình tự demo chi tiết (5 bước)

### Bước 1: Công ty chưa tin cậy & tự động cấp tin cậy (BR-11)
1. **Recruiter** đăng nhập, mở `/recruiter/jobs`:
   - Cho thấy tin thứ 3 đang ở trạng thái **Đang chờ duyệt** (`PENDING`) cùng giải thích công ty chưa tin cậy.
2. **Admin** mở `/admin/companies`:
   - Công ty của Recruiter đang có **2 tin sạch**, `violationCount = 0`, chưa có huy hiệu **Tin cậy**.
3. **Admin** mở `/admin/jobs` và bấm **Duyệt** tin thứ 3 của công ty:
   - Quay lại `/admin/companies`: công ty tự động chuyển sang huy hiệu **Tin cậy** (`isTrusted = true`, số tin sạch = 3).
   - Recruiter nhận thông báo được cấp trạng thái **Công ty tin cậy**.

### Bước 2: Tự động duyệt tin cho công ty tin cậy (BR-09)
1. **Recruiter** tạo một tin tuyển dụng mới (tin thứ 4) và gửi duyệt:
   - Tin lập tức chuyển sang trạng thái **Đã tự động duyệt** (`APPROVED`, `approvalSource = AUTO_TRUSTED`) mà không cần Admin duyệt.
2. **Admin** mở `/admin/jobs`:
   - Chỉ cần chỉ vào cột nguồn duyệt hiển thị **Tự động** (`AUTO_TRUSTED`), xác nhận Admin không phải thao tác duyệt tay.
3. Mở trang công khai `/jobs`:
   - Tin thứ 4 đã hiển thị ngay cho ứng viên tìm kiếm và xem chi tiết.

### Bước 3: Ứng viên báo cáo tin vi phạm & cơ chế tự ẩn (BR-10)
1. **Candidate 1** đăng nhập, mở chi tiết tin thứ 4 (`/jobs/:id`) **hoặc** khung Split-View tại `/jobs`, bấm **Báo cáo tin** / **Báo cáo**, chọn lý do (ví dụ `SCAM`) và gửi:
   - Nút chuyển thành **Đã báo cáo**; tin vẫn hiển thị bình thường (chưa đủ ngưỡng 3 người, không lộ số báo cáo cho ứng viên).
2. **Candidate 2** đăng nhập và báo cáo cùng tin trên (ví dụ `MISLEADING`):
   - Tin vẫn hiển thị bình thường (mới 2/3 báo cáo).
3. **Candidate 3** đăng nhập và báo cáo tin đó (ví dụ `DUPLICATE`):
   - **Hệ thống kích hoạt BR-10:** Tin lập tức quay về `PENDING` (`hiddenByReportsAt != null`), biến mất khỏi trang `/jobs`.
   - Công ty bị thu hồi `isTrusted = false` và Recruiter nhận email thông báo tin bị ẩn do báo cáo.
   - *(Điểm nhấn bảo toàn dữ liệu)* Khi tin còn báo cáo `OPEN`, Recruiter **không thể xóa mềm** tin đó, và ở `/admin/jobs` nút Duyệt/Từ chối bị ẩn để buộc Admin xử lý tập trung tại `/admin/reports`.

### Bước 4: Admin xử lý hàng đợi báo cáo (UC29)
1. **Admin** mở `/admin/reports`:
   - Thấy tin thứ 4 nằm trong hàng đợi với số lượng **3 báo cáo**, hiển thị chi tiết từng lý do và trạng thái đã tự ẩn.
2. Minh họa 1 trong 2 hướng xử lý (khuyến nghị trình diễn **Bỏ qua báo cáo** trước để thấy cơ chế khôi phục, sau đó nói nhanh về **Gỡ tin**):
   - **Chọn "Bỏ qua báo cáo" (`DISMISS`):** Tin khôi phục lại `APPROVED` trên `/jobs`, công ty được `TrustService.evaluate` tính lại đủ 3 tin sạch và lấy lại trạng thái **Tin cậy**.
   - *(Hoặc nêu luồng **Gỡ tin** `TAKEDOWN`: nhập lý do gỡ tin -> tin về `REJECTED`, `violationCount` tăng lên 1, công ty mất tin cậy và không tự bật lại được trừ khi Admin bật tay ở `/admin/companies` qua hộp thoại xác nhận; ngoài ra nếu từ chối tin `PENDING` thường, Recruiter cũng nhận email `JOB_REJECTED` kèm lý do.)*

### Bước 5: Kiểm tra truy vết (Audit Log) & hoàn tất
1. **Admin** mở màn hình nhật ký hoạt động (`/admin/audit-logs`):
   - Cho thấy hệ thống đã ghi nhận đầy đủ các sự kiện (kèm `actorId` của Admin thực hiện): `COMPANY_TRUST_GRANTED`, `JOB_AUTO_APPROVED`, `COMPANY_TRUST_REVOKED` (kể cả khi hệ thống tự thu hồi do báo cáo), `JOB_APPROVED` / `JOB_TAKEN_DOWN`.

---

## 4. Điểm nhấn khi chốt với giảng viên
- **Giảm tải thực sự:** Công ty uy tín đăng/sửa tin không làm tăng hàng đợi của Admin.
- **An toàn hai lớp:** Ngưỡng 3 tin sạch + không vi phạm mới được tin cậy; cộng đồng ứng viên có nút báo cáo (rate-limit 10 lần/giờ, mỗi người 1 lần/tin) để tự động ẩn tin xấu khi đủ 3 người báo cáo.
- **Minh bạch:** Mọi quyết định tự động duyệt, tự thu hồi tin cậy và gỡ tin đều có thông báo và lưu Audit Log.

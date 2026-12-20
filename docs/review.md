# Báo cáo rà soát mã nguồn: Recruitment Management System

**Ngày rà soát:** 07/12/2026 · **Nhánh:** `develop` (commit `4cb4eb6`)

**Phạm vi:** tôi đã đọc 6 tệp trong `docs/` và lần lượt từng tệp trong `backend/` (schema, migrations, các module, DTO, guard, filter, script) và `frontend/src` (API client, auth, router, các trang, component). Tôi không sửa tệp nào của dự án; `git status` vẫn sạch.

Có hai lỗi tôi đã chạy thử để xác nhận bằng một script tạm, chạy xong đã xóa ngay:
- Bản ghi `PATCH` chỉ gửi `{deadline}` sau khi qua DTO bị đổi thành `{"status":"DRAFT", "deadline": …}`.
- `CreateJobDto` gửi `status: 'APPROVED'` vẫn qua validate mà không có lỗi nào.

---

## 🔴 Critical

### C1. Recruiter tự duyệt tin, bỏ qua bước duyệt của Admin
- **Vị trí:** [create-job.dto.ts:100-107](backend/src/jobs/dto/create-job.dto.ts#L100-L107), [update-job.dto.ts:5](backend/src/jobs/dto/update-job.dto.ts#L5), [jobs.service.ts:56](backend/src/jobs/jobs.service.ts#L56), [jobs.service.ts:323-336](backend/src/jobs/jobs.service.ts#L323-L336)
- **Module:** Jobs (UC14, UC23 · FR-22, FR-33)
- **Nguyên nhân:** trường `status` dùng `@IsEnum(JobStatus)`, nên nhận mọi giá trị, kể cả `APPROVED`, `CLOSED`, `REJECTED`. `UpdateJobDto` thừa hưởng trường này, và service ghi thẳng `dto.status` vào DB.
- **Ảnh hưởng:** Recruiter gửi `POST /api/jobs` hoặc `PATCH /api/jobs/:id` kèm `{"status":"APPROVED"}` là tin hiện công khai ngay, không qua Admin. Cách này cũng mở lại được tin đã CLOSED hoặc REJECTED.
- **Đề xuất:** ở Create dùng `@IsIn([DRAFT, PENDING])`. Bỏ `status` khỏi `UpdateJobDto` và làm endpoint riêng `PATCH /jobs/:id/submit`, chỉ cho chuyển DRAFT hoặc REJECTED sang PENDING. Gom các bước chuyển trạng thái của tin vào một bảng chuyển hợp lệ, giống cách `canTransition` đang làm cho đơn ứng tuyển.

## 🟠 High

### H1. Mọi lần sửa tin đều âm thầm đưa tin về DRAFT
- **Vị trí:** [create-job.dto.ts:107](backend/src/jobs/dto/create-job.dto.ts#L107) (`status = JobStatus.DRAFT`), [jobs.service.ts:323](backend/src/jobs/jobs.service.ts#L323), [RecruiterJobsPage.tsx:290-296](frontend/src/pages/RecruiterJobsPage.tsx#L290-L296)
- **Module:** Jobs (BR-08, UC14)
- **Nguyên nhân:** `PartialType` và `OmitType` của `@nestjs/mapped-types` sao chép cả giá trị khởi tạo mặc định (qua `inheritPropertyInitializers`). Vì vậy `UpdateJobDto` luôn có `status='DRAFT'` khi client không gửi trường này. Unit test truyền object thường chứ không qua `ValidationPipe`, nên không phát hiện được.
- **Ảnh hưởng:** frontend không gửi `status` khi sửa tin đang PENDING, APPROVED hoặc CLOSED.
  - Sửa tin PENDING: tin rơi về DRAFT và biến mất khỏi hàng chờ duyệt của Admin.
  - Sửa tin CLOSED: tin thành DRAFT, mở lại được quy trình.
  - Gọi API sửa tin APPROVED mà chỉ đổi trường không quan trọng (ví dụ `deadline`): tin thành DRAFT và bị gỡ khỏi trang công khai.
- **Đề xuất:** xóa giá trị khởi tạo `= JobStatus.DRAFT` (service đã có `?? DRAFT`), cùng với cách sửa ở C1. Thêm test chạy qua `ValidationPipe` hoặc e2e cho `PATCH /jobs/:id`.

### H2. Luồng ứng tuyển UC09 chưa nối với trang việc làm
- **Vị trí:** [JobDetailPage.tsx:50-53](frontend/src/pages/JobDetailPage.tsx#L50-L53), [JobDetailPage.tsx:148-150](frontend/src/pages/JobDetailPage.tsx#L148-L150), [JobsSearchPage.tsx:794-807](frontend/src/pages/JobsSearchPage.tsx#L794-L807), [ApplicationHistoryPage.tsx:~584](frontend/src/pages/candidate/ApplicationHistoryPage.tsx)
- **Module:** Candidate / Applications (UC09, ưu tiên M, thuộc MVP)
- **Nguyên nhân:** nút "Ứng tuyển ngay" chỉ hiện thông báo "đang được hoàn thiện" (có `// TODO`). Cách duy nhất để nộp đơn là modal ở trang Lịch sử ứng tuyển, và ở đó ứng viên phải tự gõ **Job ID dạng UUID**.
- **Ảnh hưởng:** người dùng thực tế gần như không ứng tuyển được, nên luồng chính của MVP bị gãy.
- **Đề xuất:** ở JobDetailPage và JobsSearchPage mở modal chọn CV và nhập thư giới thiệu, gọi `applicationApi.applyJob({ jobId: job.id, … })`. Nếu chưa đăng nhập thì chuyển sang `/login` kèm `state.from`.

### H3. Recruiter chuyển được đơn sang WITHDRAWN, và giao diện còn gợi ý thao tác này
- **Vị trí:** [application-state-machine.ts:12-31](backend/src/applications/utils/application-state-machine.ts#L12-L31), [applications.service.ts:403-426](backend/src/applications/applications.service.ts#L403-L426), [JobApplicantsPage.tsx:21-38](frontend/src/pages/recruiter/JobApplicantsPage.tsx#L21-L38)
- **Module:** Applications (UC18, FR-13, FR-27)
- **Nguyên nhân:** bảng chuyển trạng thái không phân biệt ai thực hiện. `updateStatus` của Recruiter dùng cùng bảng với ứng viên, nên được phép đặt `WITHDRAWN`. Giao diện còn có lựa chọn "Ứng viên rút đơn".
- **Ảnh hưởng:** Recruiter đóng đơn thay ứng viên. Lịch sử ghi sai bản chất (đơn "rút" nhưng người đổi là Recruiter), và số liệu dashboard bị sai.
- **Đề xuất:** dùng `canTransition(from, to, actor)`, hoặc chặn `to === WITHDRAWN` trong `updateStatus`. Bỏ lựa chọn này khỏi `ALLOWED_TRANSITIONS` ở frontend.

## 🟡 Medium

### M1. Rút đơn không khóa lạc quan, nên ghi đè được trạng thái cuối
- **Vị trí:** [applications.service.ts:216-263](backend/src/applications/applications.service.ts#L216-L263)
- **Module:** Applications (UC11)
- **Nguyên nhân:** trạng thái được đọc ngoài transaction, rồi `update({ where: { id } })` không kiểm tra lại `status`. Hàm `updateStatus` thì đã làm đúng (dòng 432).
- **Ảnh hưởng:** nếu Recruiter đổi sang REJECTED cùng lúc ứng viên rút đơn, trạng thái cuối REJECTED bị đè thành WITHDRAWN và `fromStatus` trong lịch sử bị sai.
- **Đề xuất:** dùng `where: { id, status: currentStatus }` và đổi lỗi P2025 thành `409 Conflict`.

### M2. Thông báo rút đơn gửi cho Recruiter sai loại và sai nội dung
- **Vị trí:** [applications.service.ts:265-279](backend/src/applications/applications.service.ts#L265-L279), [email-template.ts:5-10](backend/src/notifications/email-template.ts#L5-L10), [notifications.controller.ts:10](backend/src/notifications/notifications.controller.ts#L10)
- **Module:** Notifications (UC27)
- **Nguyên nhân:**
  - Hệ thống gửi `APPLICATION_STATUS_CHANGED` cho Recruiter, nhưng mẫu email viết cho ứng viên và không nêu tên ứng viên nào.
  - Hàm `notify` được gọi **ngoài transaction**, trái với hướng dẫn trong `NOTIFICATIONS.md`.
  - Lỗi bị nuốt im lặng bởi `catch {}`.
- **Ảnh hưởng:** Recruiter nhận email khó hiểu và không xem được thông báo trong ứng dụng, vì API thông báo chỉ dành cho Candidate. Thông báo có thể mất, hoặc xuất hiện dù transaction lỗi.
- **Đề xuất:** thêm loại sự kiện `APPLICATION_WITHDRAWN` có `candidateName`, gọi `notify(..., tx)` bên trong transaction. Nếu không cần báo cho Recruiter thì bỏ lời gọi này.

### M3. Lịch phỏng vấn không tự hủy khi đơn kết thúc
- **Vị trí:** [interviews.service.ts:43-49](backend/src/interviews/interviews.service.ts#L43-L49), [applications.service.ts:429-464](backend/src/applications/applications.service.ts#L429-L464)
- **Module:** Interviews / Applications (BR-07, UC26)
- **Nguyên nhân:** khi đơn chuyển sang REJECTED hoặc WITHDRAWN, các buổi phỏng vấn tương lai vẫn giữ `cancelledAt = null`.
- **Ảnh hưởng:** ứng viên vẫn thấy lịch "Sắp diễn ra" và không nhận được email hủy.
- **Đề xuất:** trong cùng transaction đổi trạng thái hoặc rút đơn, `updateMany` các interview có `scheduledAt > now` và `cancelledAt` null, rồi gửi `INTERVIEW_CANCELLED`.

### M4. API công khai lộ email Recruiter
- **Vị trí:** [companies.service.ts:108-115](backend/src/companies/companies.service.ts#L108-L115)
- **Module:** Companies (UC06)
- **Nguyên nhân:** `GET /api/companies/:id` không cần đăng nhập nhưng trả về `owner.email`.
- **Ảnh hưởng:** khách có thể quét UUID để thu thập email của mọi Recruiter. Đây là rò rỉ dữ liệu cá nhân.
- **Đề xuất:** bỏ `owner` (ít nhất là `email`) khỏi select công khai. Nếu cần thì tách riêng một endpoint cho Admin.

### M5. Hạn nộp hồ sơ lệch múi giờ, tin hết hạn ngay sáng ngày hạn
- **Vị trí:** [RecruiterJobsPage.tsx:273](frontend/src/pages/RecruiterJobsPage.tsx#L273), [RecruiterJobsPage.tsx:74-79](frontend/src/pages/RecruiterJobsPage.tsx#L74-L79), [jobs.service.ts:98](backend/src/jobs/jobs.service.ts#L98), [applications.service.ts:50](backend/src/applications/applications.service.ts#L50)
- **Module:** Jobs / Applications (BR-03, FR-20)
- **Nguyên nhân:** `new Date('YYYY-MM-DD').toISOString()` cho ra 00:00 UTC, tức 07:00 sáng giờ Việt Nam. Backend lại so sánh `deadline >= now`.
- **Ảnh hưởng:** tin bị ẩn và ngừng nhận đơn từ 07:00 sáng ngày hạn, nên ứng viên mất gần trọn ngày cuối.
- **Đề xuất:** gửi cuối ngày theo giờ địa phương (ví dụ `new Date(\`${d}T23:59:59\`)`), hoặc lưu kiểu `@db.Date` và so sánh với đầu ngày hôm sau.

### M6. Màn hình ứng viên theo tin (UC16) chưa nối và gọi API mỗi lần gõ phím
- **Vị trí:** [JobApplicantsPage.tsx:42-87](frontend/src/pages/recruiter/JobApplicantsPage.tsx#L42-L87), [RecruiterJobsPage.tsx:430-436](frontend/src/pages/RecruiterJobsPage.tsx#L430-L436)
- **Module:** Recruiter (UC16, UC17)
- **Nguyên nhân:**
  - Recruiter phải tự gõ Job ID; không có danh sách tin để chọn.
  - `useEffect` phụ thuộc `jobId`, nên mỗi ký tự gõ vào lại gọi API với UUID dở dang. Backend trả 400 và giao diện báo lỗi liên tục.
  - Nút xem ứng viên ở trang Quản lý tin chỉ hiện thông báo TODO.
- **Ảnh hưởng:** chức năng có ưu tiên M gần như không dùng được.
- **Đề xuất:** dùng dropdown chọn tin (đã có `/recruiter/interviews/jobs` hoặc `/jobs/my-jobs`), và cho trang Quản lý tin điều hướng sang `/recruiter/applicants?jobId=…`.

### M7. Danh sách đơn không phân trang, chỉ thấy 20 bản ghi đầu
- **Vị trí:** [ApplicationHistoryPage.tsx:47-61](frontend/src/pages/candidate/ApplicationHistoryPage.tsx#L47-L61), [JobApplicantsPage.tsx:61-81](frontend/src/pages/recruiter/JobApplicantsPage.tsx#L61-L81)
- **Module:** Applications (FR-12, FR-25)
- **Nguyên nhân:** frontend không gửi `page` và không render phân trang, trong khi backend mặc định `pageSize=20`.
- **Ảnh hưởng:** ứng viên có hơn 20 đơn, hoặc tin có hơn 20 hồ sơ, sẽ không thấy phần còn lại.
- **Đề xuất:** thêm state `page` và component `Pagination` dùng `meta` mà API đã trả về.

### M8. Admin đổi được vai trò người dùng mà không có ràng buộc
- **Vị trí:** [users.controller.ts:16-38](backend/src/users/users.controller.ts#L16-L38), [update-user.dto.ts](backend/src/users/dto/update-user.dto.ts), [users.service.ts:78-81](backend/src/users/users.service.ts#L78-L81)
- **Module:** Users / Admin (UC21)
- **Nguyên nhân:** `PATCH /users/:id` cho đổi `role` tùy ý: nâng lên ADMIN, hạ Recruiter đang có công ty và tin đăng, thậm chí tự hạ quyền của chính mình. `POST /users` tạo được ADMIN.
- **Ảnh hưởng:** dữ liệu mồ côi (Recruiter thành Candidate mà công ty và tin vẫn công khai), có thể mất Admin cuối cùng, và không có audit.
- **Đề xuất:** chặn đổi role khi người dùng đã có công ty hoặc đơn ứng tuyển, chặn tự hạ quyền, chặn hạ Admin cuối cùng. Nếu các endpoint `/users` chỉ là mẫu thì nên bỏ, vì `/admin/users` đã đủ.

### M9. Xóa cứng tin sẽ xóa dây chuyền các đơn ứng tuyển (trái BR-05)
- **Vị trí:** [schema.prisma:211](backend/prisma/schema.prisma#L211) (`onDelete: Cascade`), [crawl-jobs.ts:~494](backend/scripts/crawl-jobs.ts)
- **Module:** Schema / script seed
- **Nguyên nhân:** quan hệ `Application.job` dùng `Cascade`, và lệnh `npm run crawl -- --clean` chạy `job.deleteMany({})`.
- **Ảnh hưởng:** chạy script trên DB có dữ liệu thật sẽ xóa sạch đơn ứng tuyển, lịch sử và lịch phỏng vấn.
- **Đề xuất:** đổi thành `onDelete: Restrict` (cần tạo migration mới). Script chỉ nên xóa tin chưa có đơn, và từ chối chạy khi `NODE_ENV=production`.

## 🟢 Low

| # | Vị trí | Mô tả và ảnh hưởng | Đề xuất |
|---|---|---|---|
| L1 | [applications.service.ts:236-260](backend/src/applications/applications.service.ts#L236-L260) | `include: statusHistory` được đọc trước khi tạo dòng lịch sử WITHDRAWN, nên timeline trong modal sau khi rút đơn thiếu bước cuối | Đọc lại sau khi tạo dòng lịch sử |
| L2 | [cvs.service.ts:14-25](backend/src/cvs/cvs.service.ts#L14-L25), [applications.service.ts:135](backend/src/applications/applications.service.ts#L135), [applications.service.ts:335](backend/src/applications/applications.service.ts#L335) | Trả `fileKey` (đường dẫn lưu trữ nội bộ) ra client | Bỏ khỏi select |
| L3 | [local-storage.service.ts:146](backend/src/common/storage/local-storage.service.ts#L146), [local-storage.service.ts:162-164](backend/src/common/storage/local-storage.service.ts#L162-L164) | Thông báo lỗi kèm message của hệ điều hành (đường dẫn tuyệt đối) và key trả về client | Chỉ ghi log chi tiết, trả câu thông báo chung |
| L4 | [all-exceptions.filter.ts:35-48](backend/src/common/filters/all-exceptions.filter.ts#L35-L48) | Không xử lý lỗi Prisma P2003 (khóa ngoại), nên ra 500, ví dụ khi xóa CV trùng lúc với ứng tuyển | Đổi P2003 thành 409 |
| L5 | [cvs.service.ts:155-175](backend/src/cvs/cvs.service.ts#L155-L175), [cvs.service.ts:65-77](backend/src/cvs/cvs.service.ts#L65-L77) | `isDefault:false` để lại tình trạng không CV nào mặc định; upload đồng thời lần đầu ra 2 CV mặc định; `name` không trim, chuỗi rỗng vẫn qua | Ràng buộc luôn có đúng một CV mặc định; dùng `@IsNotEmpty` và trim |
| L6 | [admin.service.ts:205-262](backend/src/admin/admin.service.ts#L205-L262) | Duyệt hoặc từ chối tin bị TOCTOU: Recruiter sửa giữa chừng thì Admin duyệt nội dung khác | `updateMany({ where: { id, status: PENDING } })` và kiểm tra `count` |
| L7 | [apiClient.ts](frontend/src/api/apiClient.ts), [RecruiterDevBar.tsx](frontend/src/components/RecruiterDevBar.tsx), [users.api.ts](frontend/src/api/users.api.ts), `components/Navbar.tsx`, `common/Navbar.tsx`, `PlaceholderPage.tsx` | Mã chết, không được import. Riêng `apiClient` đọc token từ localStorage và gửi header giả `x-user-id`/`x-user-role`; `users.api` tạo tài khoản với mật khẩu cứng `Password123!`. Hiện chưa gây hại nhưng nguy hiểm nếu bị dùng lại | Xóa; bỏ phần dự phòng `getStoredRecruiterId` |
| L8 | [GuestOnlyRoute.tsx:12-14](frontend/src/features/auth/GuestOnlyRoute.tsx#L12-L14) | Sau đăng nhập chuyển về `from` mà không xét vai trò, nên dễ rơi vào `/forbidden` | Chỉ dùng `from` khi vai trò phù hợp |
| L9 | [ApplicationHistoryPage.tsx:47-65](frontend/src/pages/candidate/ApplicationHistoryPage.tsx#L47-L65) | `keyword` nằm trong deps nên gọi API mỗi lần gõ phím, dù đã có nút và phím Enter | Tách `appliedKeyword` riêng |
| L10 | [RecruiterJobsPage.tsx:262-296](frontend/src/pages/RecruiterJobsPage.tsx#L262-L296), [RecruiterCompanyPage.tsx:167-175](frontend/src/pages/RecruiterCompanyPage.tsx#L167-L175) | Form gửi lại toàn bộ trường, nên sửa tin APPROVED lúc nào cũng bị duyệt lại; `|| undefined` khiến không xóa được trường tùy chọn (lương, yêu cầu, website…) | Chỉ gửi trường đã đổi; gửi `null` khi xóa |
| L11 | [email-template.ts:9](backend/src/notifications/email-template.ts#L9) | Email hiện mã enum thô (`APPLIED → REVIEWING`) | Ánh xạ sang nhãn tiếng Việt |
| L12 | [companies.service.ts:116-123](backend/src/companies/companies.service.ts#L116-L123) | Trang công ty liệt kê cả tin APPROVED đã hết hạn, không khớp FR-20 | Thêm điều kiện `deadline` |
| L13 | [companies.service.ts:31](backend/src/companies/companies.service.ts#L31) | Cho tài khoản ADMIN sở hữu công ty, trái quy ước "Recruiter thuộc một công ty" | Chỉ cho RECRUITER |
| L14 | DTO: `create-job.dto.ts`, `query-applications.dto.ts`, `query-jobs.dto.ts` | Không kiểm tra hạn nộp ở tương lai; `skills` không giới hạn độ dài từng phần tử; `keyword` và `location` thiếu `@MaxLength` | Bổ sung các validator |
| L15 | [backend/Dockerfile:9](backend/Dockerfile#L9) | `docker compose up` không chạy `prisma migrate deploy`, nên DB mới không có bảng | Thêm `npx prisma migrate deploy` vào CMD |

---

## Các phần đã kiểm tra và không thấy lỗi
- **Auth (UC01-04, BR-06):** refresh token có xoay vòng và phát hiện dùng lại theo family; khóa tài khoản thì thu hồi mọi token; `JwtAuthGuard` đọc lại trạng thái user từ DB mỗi request; cookie `httpOnly`; giới hạn 5 lần đăng nhập mỗi phút; chống dò email qua thời gian phản hồi bằng hash giả.
- **Upload và tải CV:** kiểm tra chữ ký nội dung PDF/DOCX ở backend, đổi tên file bằng UUID, chống path traversal, stream có xử lý lỗi và `Content-Disposition` theo RFC 5987, kiểm quyền tải CV đúng đặc tả.
- **Interviews:** transaction Serializable, kiểm tra quyền sở hữu, BR-07 được thực thi, thời gian lưu UTC.
- **Notification worker:** cơ chế lease và claim, retry sau 30 giây và 2 phút đúng như `NOTIFICATIONS.md`.
- **Frontend:** axios gộp các lần refresh đồng thời thành một, access token chỉ giữ trong bộ nhớ, `ProtectedRoute` theo vai trò. Không có XSS: không dùng `dangerouslySetInnerHTML`, `website` được kiểm tra bằng `@IsUrl`, liên kết phỏng vấn chỉ nhận http/https.

## Trạng thái test
- **Frontend:** 34/34 test đạt.
- **Backend:** 139/141 test đạt, 5 suite lỗi. Nguyên nhân là **Prisma Client trên máy bạn đã cũ** (sinh ngày 13/11, chưa có enum `ApplicationStatus`), không phải lỗi mã nguồn. Chạy `npx prisma generate` trong `backend/` sẽ hết. CI có bước generate nên không bị ảnh hưởng.
- Test hiện tại không bắt được C1 và H1 vì chúng truyền object thường chứ không qua `ValidationPipe`. Nên thêm test e2e cho `POST` và `PATCH /api/jobs`.

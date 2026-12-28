# Rà soát dự án Recruitment Management System — lần 5

**Ngày rà soát:** 28/12/2026  
**Cập nhật trạng thái:** 28/12/2026 (nhánh `fix/review-5-issues`)  
**Phạm vi:** Toàn bộ tài liệu trong `docs/` (13 file), toàn bộ mã nguồn `backend/` (module nghiệp vụ, core, auth, users, audit, notifications, common, config, `schema.prisma`, migrations, `Dockerfile`, crawler), toàn bộ mã nguồn `frontend/` (`src/`, config, `Dockerfile`), [.github/workflows/ci.yml](../.github/workflows/ci.yml) và [docker-compose.yml](../docker-compose.yml).  
**Lưu ý:** Đánh giá dựa trên mã nguồn thực tế và kết quả chạy build/lint/unit test; các lỗi đồng thời (race condition) là rủi ro suy ra từ luồng ghi DB, chưa được tái hiện bằng kiểm thử tích hợp tải cao trên PostgreSQL.

---

## 1. Kết quả kiểm tra tự động (sau khi sửa)

| Hạng mục | Kết quả | Ghi chú |
|---|---:|---|
| Backend build (`nest build`) | Đạt | Exit code 0 |
| Backend lint (`eslint`) | Đạt | 0 lỗi (đã sửa format Prettier ở `jobs.service.spec.ts`) |
| Backend unit tests (`jest`) | **287/287** (25 suites) | Đạt toàn bộ (giảm 1 suite do xóa boilerplate `app.controller.spec.ts`) |
| Frontend build (`tsc -b && vite build`) | Đạt | Cảnh báo bundle `dist/assets/index-*.js` ~767.3 kB (> 500 kB) |
| Frontend lint (`eslint .`) | Đạt | 0 lỗi |
| Frontend unit tests (`vitest run`) | **45/45** (14 files) | Đạt toàn bộ |

`prisma/schema.prisma` khớp đầy đủ với toàn bộ các file migration (đã bổ sung migration [20261228164000_add_missing_fk_indexes](../backend/prisma/migrations/20261228164000_add_missing_fk_indexes/migration.sql)).

### Đối chiếu nhanh với `review_4.md`

- **H1 (`review_4.md`):** `JobReportsService.create()` đã khóa hàng `jobs` bằng `FOR UPDATE` — **Đã khắc phục**.
- **H2 (`review_4.md`):** `RefreshTokensService.rotateIfActiveAndUnlocked()` đã dùng `FOR UPDATE` — **Đã khắc phục**.
- **M3 (`review_4.md`):** [docker-compose.yml](../docker-compose.yml) đã ghi chú chỉ dành cho dev local, bind DB về `127.0.0.1:5432:5432`, tách bản production sang `docker-compose.prod.yml` — **Đã xử lý**.
- **M4 (`review_4.md`):** [.github/workflows/ci.yml](../.github/workflows/ci.yml) đã có đủ 3 job `backend-ci`, `backend-e2e`, `frontend-ci` — **Đã khắc phục**.
- **L1 (`review_4.md`):** Đã có endpoint upload & phục vụ logo công ty (`POST /companies/logo` + `getLogoFile()`) — **Đã khắc phục**.

---

## 2. Lịch sử sửa trên nhánh `fix/review-5-issues`

| Mốc | Nội dung |
|---|---|
| `0e92f82` | `fix(p0): resolve security and data integrity issues from review_5` |
| `3dedef4` | `fix(p1): improve operational stability, security hardening, and UX` |
| `65f93af` | `fix(p2): tighten business logic, audit actor tracking, and UI polish` |
| `f381b5b` | `fix(medium): resolve remaining backend and frontend medium issues` |
| *Working tree (chưa commit)* | Nhóm Low & Docs theo lựa chọn của người dùng (ẩn field nội bộ `GET /api/companies/:id`, xóa boilerplate `app.controller`/`app.service`, gỡ mã UC khỏi UI, đồng bộ `docs/`, và các sửa Low BE/FE rõ ràng). |

---

## 3. Các lỗi **ĐÃ FIX XONG**

### 3.1 High (13/13 — Đã fix đủ 100%)

| Mã | Mô tả | Mốc sửa |
|---|---|---|
| **H1** | Xóa `approvalSource` khi tin `APPROVED` quay về `PENDING` do sửa nội dung; lọc `hiddenByReportsAt: null` trong `TrustService.countCleanJobs()` / `countCleanJobsByCompanyIds()`. | `0e92f82` |
| **H2** | Bọc toàn bộ `JobReportsService.resolve()` trong `$transaction` + khóa hàng `FOR UPDATE`, ràng buộc `status` khi khôi phục (`DISMISS`), bắt `P2025`. | `0e92f82` |
| **H3** | `AdminService.executeTakedownInTransaction()` ràng buộc `status IN (APPROVED, PENDING)` và đọc `company.isTrusted` trong `tx`; `takedownJob()` bắt `P2025`. | `0e92f82` |
| **H4** | `TrustService.evaluate()` dùng `updateMany` có điều kiện chống gửi trùng `COMPANY_TRUST_GRANTED`. | `0e92f82` |
| **H5** | `UsersService.update()` chạy trong `$transaction` mức `Serializable`, bắt `P2034`, chỉ định rõ field cập nhật. | `0e92f82` |
| **H6** | `CvsService.delete()` đưa kiểm tra CV/đơn ứng tuyển vào trong `$transaction`, bắt `P2003` và log warning khi xóa file vật lý thất bại. | `0e92f82` |
| **H7** | `sync-db.ts` chặn dùng mật khẩu cứng `'Password123!'` trên `production` nếu thiếu `CRAWL_DEFAULT_PASSWORD` (>= 12 ký tự). | `3dedef4` |
| **H8** | Thêm `app.enableShutdownHooks()` ở `main.ts`; chạy `USER node` và `exec node dist/main` trong `backend/Dockerfile`. | `3dedef4` |
| **H9** | Chặn protocol-relative Open Redirect (`//`, `/\`) trong `GuestOnlyRoute.tsx`. | `0e92f82` |
| **H10** | BE siết `@IsUrl({ require_protocol: true, protocols: ['http', 'https'] })` cho `website`; FE thêm helper `toSafeHttpUrl` dùng ở cả 4 trang render `company.website`. | `0e92f82` |
| **H11** | `apiRequest` (`frontend/src/api/client.ts`) forward `headers`/`signal` và bắt lỗi `JSON.parse`. | `3dedef4` |
| **H12** | Guard chống stale response (`latestRequestRef`) cho `ApplicationHistoryPage.tsx` và `JobApplicantsPage.tsx`. | `3dedef4` |
| **H13** | Đồng bộ lại state khi URL `searchParams` đổi trong `JobsSearchPage.tsx` (dùng pattern `prevSearchParamsKey` chuẩn React 19). | `3dedef4` |

### 3.2 Medium — Đã fix xong (16/27)

- **M1:** Chặn `customFilename` là `.`/`..` và kiểm tra containment cuối cùng trước khi `writeFile` trong `LocalStorageService.upload()` (`3dedef4`).
- **M2:** Chỉ bật Swagger UI ngoài `production` và siết check prefix CSP (`=== DOCS_PATH || startsWith('/api/docs/')`) trong `main.ts` (`65f93af`).
- **M3:** Thêm `@Throttle` cho `/auth/register` & `/auth/refresh`; thêm `@SkipThrottle()` cho `/health` (`3dedef4`).
- **M4:** Truyền `actorId` vào `approveJob`, `rejectJob`, `trustCompany`, `untrustCompany` (`65f93af`), và `lockUser`, `unlockUser` kèm điều kiện `isLocked` + audit log `USER_LOCKED`/`USER_UNLOCKED` (`f381b5b`).
- **M6:** Đồng bộ múi giờ Việt Nam (`Asia/Ho_Chi_Minh`, `GMT+7`) trong `email-template.ts` (`65f93af`), `companies.service.ts`, `job-reports.service.ts`, và `jobs.service.ts` (`f381b5b`).
- **M7:** `JobsService.update()` chặn sửa tin `CLOSED` và so sánh giá trị thực sự đổi (kể cả mảng `skills`) trước khi reset `APPROVED -> PENDING`; `submit()` chặn gửi duyệt tin quá hạn (`f381b5b`).
- **M8:** Sửa lọc lương 1 đầu `null` (`salaryMax = null` hoặc `salaryMin = null`) trong `JobsService.findAllPublic()` (`65f93af`).
- **M10:** Đưa kiểm tra CV vào trong `$transaction` (`f381b5b`) và bắt `P2003` -> `400` (`65f93af`) ở `ApplicationsService.apply()`.
- **M11:** Bổ sung 5 index FK trong `schema.prisma` kèm migration `20261228164000_add_missing_fk_indexes` (`3dedef4`).
- **M12:** Siết `.int().min(1)` (và `.max(65535)` cho `PORT`) trong `env.validation.ts`; bổ sung `CORS_ORIGINS`, `TRUST_PROXY`, `STORAGE_DIR` vào `backend/.env.example` (`3dedef4`).
- **M17 (Crawler):** Allowlist hostname `vietnamworks.com` chống SSRF (`65f93af`); lọc `deletedAt: null` và bỏ qua tin `CLOSED`/`REJECTED` trong `sync-db.ts`; kiểm tra `Invalid Date` trong `topdev.ts` và `vietnamworks.ts` (`f381b5b`).
- **M18:** Gọi `queryClient.clear()` trong `AuthProvider.login()` (`3dedef4`).
- **M20:** Hiển thị lỗi thay vì nuốt lỗi im lặng ở `HomePage.tsx` (`65f93af`), `ApplicationHistoryPage.tsx` và `JobApplicantsPage.tsx` (`f381b5b`).
- **M22:** Chỉ hiển thị nút `"Đóng tin"` khi `job.status === 'APPROVED'` và validate `salaryMin`/`salaryMax` số nguyên không âm + `deadline` tương lai trong `RecruiterJobsPage.tsx` (`f381b5b`).
- **M23:** Sửa thông báo lỗi `ownerId` cũ trong `RecruiterCompanyPage.tsx` (`65f93af`).
- **M26:** Đổi fallback `baseURL` của `frontend/src/lib/api.ts` thành `'/api'` (`3dedef4`).

### 3.3 Low & Docs — Đã fix xong

**Backend:**
- Dùng chung cookie options helper cho `setRefreshCookie`/`clearRefreshCookie` (`65f93af`).
- Siết `ResponseInterceptor.isPaginated()` kiểm tra `Array.isArray(data.items)` (`65f93af`).
- `AllExceptionsFilter` map `P2000`/`P2023` -> `400` và dùng `req.path` thay `req.url` (`65f93af`).
- Thêm `@Transform(trim)` cho `UpdateApplicationStatusDto.note` và chuẩn hóa mẫu email `APPLICATION_WITHDRAWN` (`65f93af`).
- **A1** *(working tree)*: Ẩn `ownerId`, `violationCount`, `trustLocked` khỏi `GET /api/companies/:id` công khai bằng `select`; tách truy vấn nội bộ `{ id, ownerId }` trong `CompaniesService.update()`.
- **A3** *(working tree)*: Xóa boilerplate `app.controller.ts`, `app.service.ts`, `app.controller.spec.ts` và gỡ khỏi `app.module.ts`.
- *(working tree)*: Bắt `P2002` trong `CompaniesService.create()`; thêm `ParseUUIDPipe({ optional: true })` cho `ownerId` ở `GET /companies/my-company`; `JobsService.remove()` check `deletedAt: null` và gán `closedAt`; `AdminService.getDashboard()` lọc `job: { deletedAt: null }` khi đếm `applicationCount`; bỏ query `tx.user.findUnique` dư thừa ở `CandidatesService.updateProfile()`; trim `QueryUsersDto.keyword`; `@IsIn` cho `QueryAuditLogsDto.action`/`entityType`; sửa `--limit=0` ở `crawl-jobs.ts`; dùng `Promise.allSettled` cô lập lỗi update từng tin ở `sync-db.ts`.

**Frontend:**
- Thêm `role="dialog"`, `aria-modal="true"`, `aria-label="Đóng"` cho `Modal.tsx` (`65f93af`).
- Guard sớm khi `companyId`/`jobId` rỗng ở `CompanyDetailPage.tsx` và `JobDetailPage.tsx` (`65f93af`).
- Sửa comment `"Tab 3"` và disable nút `"Hủy bỏ"` trong hộp thoại từ chối/gỡ tin ở `AdminPage.tsx` (`65f93af`, `f381b5b`).
- **A2** *(working tree)*: Gỡ mã `(UC08)`, `(UC10, UC11)`, `(UC11)`, `(UC29)` khỏi UI người dùng cuối ở `CvsPage.tsx`, `ApplicationHistoryPage.tsx` (kèm test) và `AdminReportsPage.tsx`.
- *(working tree)*: Chỉ gọi `JSON.stringify(log.metadata)` 1 lần mỗi dòng ở `AuditLogsPage.tsx`; bổ sung `'vi-VN'` cho `toLocaleDateString('vi-VN')` / `toLocaleString('vi-VN')` ở `ApplicationHistoryPage.tsx`, `CvsPage.tsx`, `JobApplicantsPage.tsx`.

**Docs (A4 — *working tree*):**
- [giam-tai-duyet-tin-giai-phap-1-5.md](./giam-tai-duyet-tin-giai-phap-1-5.md): sửa tổng số bảng ERD từ 11 → **12 bảng** (gồm `audit_logs`), thêm `PATCH /api/jobs/:id/submit`, đồng bộ tiền tố `/api/jobs/:id/report` & `/api/admin/reports`.
- [Phân chia công việc.md](./Ph%C3%A2n%20chia%20c%C3%B4ng%20vi%E1%BB%87c.md): đồng bộ `GET /api/jobs`, ngoại lệ BR-09 cho BR-08, chữ ký `canTransition(from, to, actor)`.
- [TEAM_GUIDE_1.md](./TEAM_GUIDE_1.md): cập nhật trạng thái CI & Auth đã xong, `GET /api/jobs`, `canTransition(from, to, actor)`, lưu ý Swagger chỉ bật ngoài production và container backend tự chạy `prisma migrate deploy`.
- [Usecase & FR.md](./Usecase%20&%20FR.md): cập nhật trạng thái UC11/12/20/24/25/26 và UC28–29 là **đã triển khai**, tách rõ FR-06/07/16 là chưa triển khai.

---

## 4. Các lỗi **CÒN LẠI (CHƯA FIX / FIX DỞ)** và lý do

### 4.1 Medium — Fix dở (7 mục)

| Mã | Đã làm | Phần còn thiếu | Lý do chưa fix |
|---|---|---|---|
| **M5** | `rejectJob()` đã đọc `company.isTrusted` bên trong `tx` (`f381b5b`). | Chưa thêm enum DB `JOB_REJECTED` và gửi thông báo cho Recruiter khi tin của công ty thường bị từ chối. | Cần thêm giá trị mới vào enum PostgreSQL `NotificationType` (migration mới) và cập nhật worker/template. |
| **M9** | `reschedule()`/`cancel()` đã chặn lịch phỏng vấn đã qua trong quá khứ (`65f93af`). | `create()` chưa kiểm tra trùng lịch active và chưa chặn đặt lịch mới khi đơn ở trạng thái `OFFERED`. | Chưa có đặc tả rõ ràng trong `docs/` về quy tắc trùng lịch và việc đặt lịch ở `OFFERED`. |
| **M13** | `rotateIfActiveAndUnlocked()` đã kiểm tra `expiresAt > now` (`65f93af`). | Chưa có job/cron dọn `refresh_tokens` hết hạn/thu hồi và `audit_logs` cũ. | Cần chốt chính sách lưu trữ dữ liệu (retention) và cơ chế chạy (cron nội bộ hay script ngoài). |
| **M14** | `NotificationEmailWorker` đã log message lỗi thay vì `catch {}` (`f381b5b`). | Chưa tăng `emailAttempts` ngay lúc claim lease. | Sửa luồng lease/retry dễ ảnh hưởng logic đếm lần thử và các unit test hiện tại. |
| **M15** | Đã thêm `@Throttle` (10 req/phút) cho `POST /companies/logo` (`f381b5b`). | Chưa xóa/dọn file logo cũ (orphan file) khi đổi logo hoặc hủy tạo công ty. | `logo` được upload trước khi Recruiter bấm lưu công ty; xóa ngay dễ xóa nhầm ảnh đang dùng nếu người dùng hủy form. |
| **M16** | Đã siết `website` (`http/https`) và `bio`, `skills`, `experience`, `education`, `avatarUrl` (`0e92f82`, `f381b5b`). | `CreateCompanyDto.logoUrl` vẫn chỉ `@IsString @MaxLength(500)`. | Cần chấp nhận đồng thời cả URL tuyệt đối (`http://`/`https://` từ crawler) lẫn đường dẫn tương đối nội bộ (`/api/companies/logos/<filename>`). |
| **M25** | Đã disable nút `"Hủy bỏ"` ở cả hộp thoại từ chối và gỡ tin trong `AdminPage.tsx` (`65f93af`, `f381b5b`). | Chưa thêm hộp thoại xác nhận khi khóa user hoặc tắt `isTrusted` công ty. | Chưa hỏi người dùng vì thay đổi luồng thao tác nhanh của Admin. |

### 4.2 Medium — Chưa fix (4 mục)

| Mã | Vấn đề | Lý do chưa fix |
|---|---|---|
| **M19** | Chưa hợp nhất 2 API client (`src/lib/api.ts` vs `src/api/client.ts`), type envelope và 2 component `Pagination`. | Refactor diện rộng (> 15 file frontend + test), không nên gộp chung với commit sửa lỗi nghiệp vụ/bảo mật. |
| **M21** | Còn dùng `window.alert`/`window.confirm` ở `ApplicationHistoryPage.tsx`, `CvsPage.tsx`, `JobApplicantsPage.tsx`. | Refactor UI trên 3 trang và cần cập nhật test đang kiểm tra dialog/button cũ. |
| **M24** | `JobsSearchPage.tsx` chưa có `ReportJobModal` ở khung Split-View bên phải. | Là bổ sung tính năng UX mới vào trang lớn nhất FE (> 1.000 dòng), chưa có test bao phủ sẵn. |
| **M27** | `frontend/Dockerfile` vẫn chỉ chạy `npm run dev`. | `docker-compose.yml` đang gọi `build: ./frontend` không có `target:`; đổi Dockerfile sang multi-stage `production` mà không kèm `nginx.conf` và sửa `docker-compose.yml` sẽ làm hỏng `docker compose up` local. |

### 4.3 Low / Code quality / Dead code — Chưa fix

- **Backend (chưa đụng tới do ưu tiên thấp / không được chọn):**
  - `UsersService.create()`/`update()` chưa ghi audit log.
  - `JobsService.create()` gọi `notify`/`audit.log` ngoài transaction; `findAllByRecruiter()` bỏ qua hầu hết filter/sort của `QueryJobsDto`.
  - `CvsService.lockCandidateForCvMutation()` còn guard mock `typeof tx.$queryRaw === 'function'`; `resolveCvName()` phụ thuộc timezone server.
  - `file-response.ts` còn hardcode chữ `"CV"`.
  - `readNotificationEvent()` ép kiểu chưa validate runtime bằng Zod.
  - Migration `20261219073000` không bọc `BEGIN; ... COMMIT;`; `notifications.emailNextAttemptAt` chưa dùng partial index.
  - `sync-db.ts` vẫn tạo 10% tin `PENDING` kể cả ngoài môi trường dev/test *(chưa được chọn sửa)*; `logoUrl` từ crawler chưa validate protocol `http(s)://`.
  - `ApplicationsService.downloadApplicantCv()` lặp logic kiểm quyền tải CV với `CvsService`.
  - `console.log` trong `prisma.service.ts`; `noImplicitAny: false` trong `tsconfig.json` *(chưa được chọn bật)*; `LocalStorageService.onModuleInit()` nuốt lỗi tạo thư mục; `Dockerfile` tải lại `prisma@6.19.3` bằng `npm install --no-save`.
  - `AuthService.logout()` truy vấn thừa `include: { user: true }`.
- **Frontend (chưa đụng tới / chưa được chọn xóa):**
  - Dead code: `navigation.ts`, `fetchCompanies`, `getDownloadUrl`, `getApplicantCvDownloadUrl`, `AppLink` (`Router.tsx`), `QueryRecruiterJobsParams.recruiterId` không dùng *(chưa được chọn xóa)*.
  - 4 nơi tự định nghĩa lại map label `ApplicationStatus`.
- **Tài liệu `docs/` nhỏ còn lại:**
  - `review_3.md` vs `review_4.md` là tài liệu lịch sử nên không sửa hồi tố.

---

## 5. Những quyết định cần chốt trước khi fix phần còn lại

1. **M5 (`JOB_REJECTED`):** Có thêm giá trị `JOB_REJECTED` vào enum `NotificationType` (tạo migration mới) và gửi email cho Recruiter khi tin của công ty thường bị từ chối không? Có cần hiển thị in-app cho Recruiter hay chỉ gửi email theo `NOTIFICATIONS.md`?
2. **M9 (`InterviewsService.create()`):** Có chặn đặt lịch phỏng vấn mới khi đơn đã ở `OFFERED` không? Quy tắc "trùng lịch" tính theo đúng timestamp `scheduledAt` hay theo khoảng thời gian (ví dụ 30–60 phút)?
3. **M13 (Dọn dữ liệu cũ):** Chính sách lưu trữ mong muốn là bao lâu (ví dụ xóa `refresh_tokens` hết hạn/thu hồi sau X ngày; có xóa `audit_logs` cũ không)? Chạy bằng cron trong NestJS hay script ngoài?
4. **M15 (Dọn file logo cũ):** Chấp nhận xóa file logo cũ sau khi `company.update()` thành công hay muốn bổ sung job dọn orphan file định kỳ (hoặc chuyển sang upload gắn trực tiếp với `companyId`)?
5. **M16 (`CreateCompanyDto.logoUrl`):** Cho phép validate tùy chỉnh chấp nhận `^https?://` **hoặc** `^/api/companies/logos/[a-zA-Z0-9._-]+$` không?
6. **M25 (Xác nhận trên `AdminPage`):** Có muốn thêm modal xác nhận trước khi Admin khóa/mở khóa tài khoản và bật/tắt `isTrusted` công ty không?
7. **M27 (`frontend/Dockerfile`):** Có muốn tách multi-stage `development` + `production` (kèm `nginx.conf` proxy `/api` + SPA fallback) và cập nhật `docker-compose.yml` dùng `target: development` không?
8. **M19, M21, M24 & Dead code FE:** Có muốn lên kế hoạch refactor riêng cho hợp nhất API client/`Pagination` (M19), thay `window.alert`/`window.confirm` (M21), thêm `ReportJobModal` vào Split-View (M24), và xóa 4 file/hàm dead code FE không?
9. **Cấu hình Backend Low:** Có muốn bật `noImplicitAny: true` và giới hạn 10% tin `PENDING` trong `sync-db.ts` chỉ khi `NODE_ENV !== 'production'` không?

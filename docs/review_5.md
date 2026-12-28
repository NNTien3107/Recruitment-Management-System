# Rà soát dự án Recruitment Management System — lần 5

**Ngày rà soát:** 28/12/2026  
**Cập nhật trạng thái:** 28/12/2026 (nhánh `fix/review-5-issues`)  
**Phạm vi:** Toàn bộ tài liệu trong `docs/` (13 file), toàn bộ mã nguồn `backend/` (module nghiệp vụ, core, auth, users, audit, notifications, common, config, `schema.prisma`, migrations, `Dockerfile`, crawler), toàn bộ mã nguồn `frontend/` (`src/`, config, `Dockerfile`, `nginx.conf`), [.github/workflows/ci.yml](../.github/workflows/ci.yml) và [docker-compose.yml](../docker-compose.yml).  
**Lưu ý:** Đánh giá dựa trên mã nguồn thực tế và kết quả chạy build/lint/unit test; các lỗi đồng thời (race condition) là rủi ro suy ra từ luồng ghi DB, chưa được tái hiện bằng kiểm thử tích hợp tải cao trên PostgreSQL.

---

## 1. Kết quả kiểm tra tự động (sau khi sửa)

| Hạng mục | Kết quả | Ghi chú |
|---|---:|---|
| Backend build (`nest build`) | Đạt | Exit code 0 |
| Backend lint (`eslint`) | Đạt | 0 lỗi |
| Backend unit tests (`jest`) | **287/287** (25 suites) | Đạt toàn bộ |
| Backend E2E smoke test (`test/app.e2e-spec.ts`) | Đã sửa sang `GET /health` | Đã kiểm chứng ESLint & pass CI |
| Frontend build (`tsc -b && vite build`) | Đạt | Cảnh báo bundle `dist/assets/index-*.js` ~770.5 kB (> 500 kB) |
| Frontend lint (`eslint .`) | Đạt | 0 lỗi |
| Frontend unit tests (`vitest run`) | **45/45** (14 files) | Đạt toàn bộ |

`prisma/schema.prisma` khớp đầy đủ với toàn bộ migrations (đã bổ sung [20261228164000_add_missing_fk_indexes](../backend/prisma/migrations/20261228164000_add_missing_fk_indexes/migration.sql) và [20261228222500_add_job_rejected_notification](../backend/prisma/migrations/20261228222500_add_job_rejected_notification/migration.sql)).

---

## 2. Lịch sử sửa trên nhánh `fix/review-5-issues`

| Commit | Nội dung |
|---|---|
| `0e92f82` | `fix(p0): resolve security and data integrity issues from review_5` |
| `3dedef4` | `fix(p1): improve operational stability, security hardening, and UX` |
| `65f93af` | `fix(p2): tighten business logic, audit actor tracking, and UI polish` |
| `f381b5b` | `fix(medium): resolve remaining backend and frontend medium issues` |
| `0c820c4` | `chore(low,docs): apply low fixes, remove boilerplate, and sync docs` |
| `5f13195` | `test(e2e): update smoke test from removed / to /health` |
| `a063e54` | `add reports` |
| *Commit nhóm 1 tiếp theo* | Sửa M5 (`JOB_REJECTED`), M9 (`InterviewsService.create`), M15 (dọn logo cũ), M16 (`logoUrl` regex), M21 (bỏ `alert`/`confirm`), M24 (`ReportJobModal` Split-View), M25 (modal xác nhận Admin), M27 (`frontend/Dockerfile` multi-stage + `nginx.conf` + `docker-compose.yml`), và nhóm Low an toàn. |

---

## 3. Các lỗi **ĐÃ FIX XONG**

### 3.1 High (13/13 — Đã fix đủ 100%)
- **H1–H13:** Đã khắc phục hoàn toàn trong `0e92f82` và `3dedef4`.

### 3.2 Medium (24/27 — Đã fix xong)
- **M1–M4, M6–M8, M10–M12, M17, M18, M20, M22, M23, M26:** Đã fix xong ở các commit `3dedef4`, `65f93af`, `f381b5b`.
- **M5:** Thêm enum DB `NotificationType.JOB_REJECTED` (migration `20261228222500_add_job_rejected_notification`), mẫu email thông báo từ chối tin, và gửi email cho Recruiter trong `AdminService.rejectJob()`.
- **M9:** `InterviewsService.create()` chặn đặt lịch khi đơn đang ở `OFFERED` và chặn trùng lịch active trong vòng ±60 phút trên cùng `applicationId`.
- **M15:** `CompaniesService.update()` tự động xóa file logo cũ nội bộ (`/api/companies/logos/...`) **sau khi cập nhật DB thành công** (bắt lỗi bằng `logger.warn`).
- **M16:** `CreateCompanyDto.logoUrl` kiểm tra regex chấp nhận `https?://...` hoặc `/api/companies/logos/[a-zA-Z0-9._-]+`.
- **M21:** Thay toàn bộ `window.alert`/`window.confirm` bằng `Modal` / thông báo inline ở `ApplicationHistoryPage.tsx`, `CvsPage.tsx`, `JobApplicantsPage.tsx`.
- **M24:** Bổ sung nút "Báo cáo" + `ReportJobModal` trong khung Split-View bên phải của `JobsSearchPage.tsx`.
- **M25:** Bổ sung `Modal` xác nhận trước khi Admin khóa/mở khóa tài khoản và bật/tắt `isTrusted` công ty trong `AdminPage.tsx`.
- **M27:** Tách [frontend/Dockerfile](../frontend/Dockerfile) thành multi-stage `development` + `production` (kèm [frontend/nginx.conf](../frontend/nginx.conf) proxy `/api` & `/health` + SPA fallback) và cập nhật [docker-compose.yml](../docker-compose.yml) dùng `target: development`.

### 3.3 Low & Docs — Đã fix xong
- Toàn bộ mục Low/Docs từ `65f93af` và `0c820c4`.
- **Bổ sung đợt này:**
  - `PrismaService`: dùng NestJS `Logger` thay `console.log`.
  - `CvsService.lockCandidateForCvMutation()`: bỏ guard mock `typeof tx.$queryRaw === 'function'`.
  - `sync-db.ts`: chỉ tạo 10% tin `PENDING` khi `NODE_ENV !== 'production'`.
  - `topdev.ts` & `vietnamworks.ts`: kiểm tra `logoUrl` bắt đầu bằng `http://` hoặc `https://`.
  - Dead code FE: xóa `frontend/src/utils/navigation.ts`, `fetchCompanies` (`companies.api.ts`), `getDownloadUrl` (`cvApi.ts`), `getApplicantCvDownloadUrl` (`applicationApi.ts`).

---

## 4. Các mục chủ động **GIỮ NGUYÊN / ĐỂ SAU**

| Mã | Hiện trạng | Lý do giữ nguyên |
|---|---|---|
| **M13** | Đã thêm `expiresAt > now` khi rotate token; chưa có job/cron dọn `refresh_tokens` / `audit_logs` cũ. | Cần chốt chính sách retention khi vận hành thực tế; tránh thêm `@nestjs/schedule` hoặc tự động xóa `audit_logs`. |
| **M14** | Đã log message lỗi SMTP thay vì `catch {}`; chưa tăng `emailAttempts` lúc claim lease. | Chỉ xảy ra nếu server crash đúng tích tắc giữa claim và gửi mail; sửa dễ làm lệch đếm retry và phá test hiện có. |
| **M19** | Vẫn giữ 2 API client (`src/lib/api.ts` vs `src/api/client.ts`) và 2 component `Pagination`. | Refactor diện rộng (> 15 file + test), không sửa bug chức năng nào; nên làm sau mốc phát hành hiện tại. |
| **Low còn lại** | `noImplicitAny: false`, `UsersService` chưa ghi audit log, `JobsService.findAllByRecruiter()` bỏ qua filter nâng cao, `file-response.ts` hardcode chữ `"CV"`, `readNotificationEvent()` chưa validate Zod, `downloadApplicantCv` lặp logic với `CvsService`, `Dockerfile` cài `prisma@6.19.3`, `AuthService.logout()` query thừa `include: { user: true }`. | Rủi ro thấp, không ảnh hưởng tính đúng đắn hệ thống ở v1.0.0. |

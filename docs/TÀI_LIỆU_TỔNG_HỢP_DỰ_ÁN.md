# Recruitment Management System — Tài liệu tổng hợp dự án

> Tài liệu này hợp nhất đầy đủ nội dung từ 4 tài liệu gốc: `Tổng quan dự án.md`, `Usecase & FR.md`, `Tech Stack.md` và `Phân chia công việc.md`.

## Mục lục

1. [Tổng quan dự án](#1-tổng-quan-dự-án)
2. [Tech Stack](#2-tech-stack)
3. [Danh sách Use Case](#3-danh-sách-use-case)
4. [Phạm vi MVP & trạng thái triển khai](#4-phạm-vi-mvp--trạng-thái-triển-khai)
5. [Yêu cầu chức năng (Functional Requirements)](#5-yêu-cầu-chức-năng-functional-requirements)
6. [Quy tắc nghiệp vụ (Business Rules)](#6-quy-tắc-nghiệp-vụ-business-rules)
7. [Phân công nhiệm vụ](#7-phân-công-nhiệm-vụ)

---

## 1. Tổng quan dự án

Dự án xây dựng nền tảng web kết nối nhà tuyển dụng và ứng viên, quản lý trọn quy trình từ đăng tin, nhận hồ sơ, đổi trạng thái đến phỏng vấn.

| Actor | Là ai | Việc chính |
| ----- | ----- | ----- |
| Guest | Khách chưa đăng nhập | Xem, tìm kiếm việc làm; đăng ký, đăng nhập |
| Candidate | Người tìm việc | Quản lý hồ sơ và CV, ứng tuyển, theo dõi trạng thái |
| Recruiter | Đại diện công ty | Quản lý công ty, tin tuyển dụng, ứng viên, lịch phỏng vấn |
| Admin | Quản trị hệ thống | Quản lý tài khoản, duyệt tin, xem thống kê |

Quy ước: mỗi tài khoản Recruiter thuộc đúng một công ty. Gửi email là chức năng của hệ thống, không phải actor.

---

## 2. Tech Stack

Nhóm đã chốt một stack TypeScript thống nhất, dùng chung ngôn ngữ cho cả Frontend và Backend.

| Lớp | Công nghệ | Lý do chọn |
| ----- | ----- | ----- |
| Frontend | React + Vite, React Router, TanStack Query, React Hook Form + Zod, Tailwind CSS | React phổ biến nhất trong tin tuyển dụng Fresher/Junior; TanStack Query xử lý loading, error, cache gọn |
| Backend | NestJS | Kiến trúc module, Guard, Pipe, Filter rõ ràng, phù hợp RBAC và validation |
| Database | PostgreSQL | Ràng buộc dữ liệu mạnh, enum, index tốt |
| ORM | Prisma | Schema dễ đọc, migration tốt, type-safe |
| Auth | JWT access token (15 phút) + refresh token (7 ngày, httpOnly cookie, lưu hash trong DB) | Chuẩn thực tế, tránh lưu token nhạy cảm ở localStorage |
| API docs | Swagger (`@nestjs/swagger`) | Tự sinh từ code |
| File | Local disk sau interface `StorageService` | Đơn giản khi dev, sau này đổi sang S3/R2 mà không sửa nghiệp vụ |
| Email | Nodemailer + SMTP (Mailtrap khi dev) | Đủ dùng, không cần hệ thống phức tạp |
| Test | Jest + Supertest (BE), Vitest + Testing Library (FE) | Cùng hệ sinh thái |
| DevOps | Git/GitHub, GitHub Actions, Docker + Docker Compose | CI mỗi Pull Request, chạy cả hệ thống bằng một lệnh |

Cố ý không dùng microservices, Redis, message queue, GraphQL, Kubernetes vì không đem lại giá trị tương xứng ở quy mô này.

---

## 3. Danh sách Use Case

| Mã UC | Tên | Actor | FR liên quan | Ưu tiên |
| ----- | ----- | ----- | ----- | ----- |
| UC01 | Đăng ký | Guest | FR-01 | M |
| UC02 | Đăng nhập | Người dùng | FR-02, 05 | M |
| UC03 | Đăng xuất | Người dùng | FR-03 | M |
| UC04 | Làm mới token | Người dùng | FR-04 | M |
| UC05 | Tìm kiếm, lọc việc làm | Guest, Candidate | FR-17→19 | M |
| UC06 | Xem chi tiết việc làm | Guest, Candidate | FR-20 | M |
| UC07 | Quản lý hồ sơ cá nhân | Candidate | FR-08 | M |
| UC08 | Upload, quản lý CV | Candidate | FR-09 | M |
| UC09 | Ứng tuyển | Candidate | FR-10, 11 | M |
| UC10 | Xem lịch sử ứng tuyển | Candidate | FR-12 | M |
| UC11 | Rút đơn ứng tuyển | Candidate | FR-13 | S |
| UC12 | Xem thông báo | Candidate | FR-15 | S |
| UC26 | Xem lịch phỏng vấn | Candidate | FR-14 | S |
| UC13 | Quản lý thông tin công ty | Recruiter | FR-21 | M |
| UC14 | Tạo, sửa, xóa tin tuyển dụng (hỗ trợ tự động duyệt với công ty tin cậy) | Recruiter | FR-22, 23 | M |
| UC15 | Đóng tin tuyển dụng | Recruiter | FR-24 | M |
| UC16 | Xem danh sách ứng viên theo tin | Recruiter | FR-25 | M |
| UC17 | Xem hồ sơ, tải CV ứng viên | Recruiter | FR-26 | M |
| UC18 | Cập nhật trạng thái ứng tuyển | Recruiter | FR-27 | M |
| UC19 | Quản lý lịch phỏng vấn | Recruiter | FR-28 | S |
| UC20 | Xem Dashboard tuyển dụng | Recruiter | FR-30 | S |
| UC21 | Quản lý người dùng | Admin | FR-31 | M |
| UC22 | Khóa, mở khóa tài khoản | Admin | FR-32 | M |
| UC23 | Duyệt, từ chối, gỡ tin tuyển dụng (đánh giá độ tin cậy) | Admin | FR-33 | M |
| UC24 | Xem Dashboard hệ thống | Admin | FR-34 | S |
| UC25 | Xem nhật ký hoạt động | Admin | FR-35 | S |
| UC27 | Gửi thông báo (email và in-app) | Hệ thống | FR-15, 29 | S |
| UC28 | Báo cáo tin tuyển dụng vi phạm (tự ẩn khi đủ ngưỡng) | Candidate | FR-36 | M |
| UC29 | Xử lý báo cáo, gỡ tin và quản lý công ty tin cậy | Admin | FR-37, 38 | M |

---

## 4. Phạm vi MVP & trạng thái triển khai

MVP gồm **21 use case** trong tổng số 27 use case. Nhóm chọn đưa thêm UC19 (lịch phỏng vấn) và UC27 (gửi thông báo) vào MVP để phần việc của D có nội dung thật từ sớm.

| Nhóm | Use case MVP | Phụ trách |
| ----- | ----- | ----- |
| Auth | UC01 Đăng ký, UC02 Đăng nhập, UC03 Đăng xuất, UC04 Làm mới token | Tiến |
| Công ty, tin tuyển dụng, tìm kiếm | UC13 Quản lý công ty, UC14 Tạo/sửa/xóa tin, UC15 Đóng tin, UC05 Tìm kiếm và lọc, UC06 Xem chi tiết việc làm | Nam |
| Admin | UC21 Quản lý người dùng, UC22 Khóa/mở khóa, UC23 Duyệt/từ chối tin | Nam |
| Candidate | UC07 Hồ sơ cá nhân, UC08 Upload CV, UC09 Ứng tuyển, UC10 Lịch sử ứng tuyển | Oanh |
| Ứng viên phía Recruiter | UC16 Danh sách ứng viên theo tin, UC17 Xem hồ sơ và tải CV, UC18 Cập nhật trạng thái | Oanh |
| Phỏng vấn và thông báo | UC19 Quản lý lịch phỏng vấn, UC27 Gửi thông báo (email) | Thành |

- **Mở rộng đã triển khai (6 use case):** UC11 Rút đơn, UC12 Xem thông báo in-app (Candidate), UC20 Dashboard Recruiter, UC24 Dashboard Admin, UC25 Nhật ký hoạt động, UC26 Ứng viên xem lịch phỏng vấn.
- **Mở rộng thêm đã triển khai (ngoài 27 use case ban đầu):** UC28 Báo cáo tin tuyển dụng vi phạm (Candidate), UC29 Xử lý báo cáo, gỡ tin và quản lý công ty tin cậy (Admin). Tham khảo chi tiết thiết kế và biểu đồ tại [Bieu-do-va-API-tin-cay-bao-cao.md](Bieu-do-va-API-tin-cay-bao-cao.md).
- **Nâng cao chưa triển khai (tùy chọn):** quên mật khẩu (FR-06), xác thực email (FR-07), lưu việc làm yêu thích (FR-16).

---

## 5. Yêu cầu chức năng (Functional Requirements)

### 5.1 Nhóm Auth và tài khoản

| Mã | Yêu cầu | Actor | Ưu tiên |
| ----- | ----- | ----- | ----- |
| FR-01 | Đăng ký tài khoản (chọn vai trò Candidate hoặc Recruiter) với email và mật khẩu | Guest | M |
| FR-02 | Đăng nhập, hệ thống trả access token và refresh token | Mọi vai trò | M |
| FR-03 | Đăng xuất, thu hồi refresh token | Mọi vai trò | M |
| FR-04 | Làm mới access token bằng refresh token | Mọi vai trò | M |
| FR-05 | Tài khoản bị khóa không thể đăng nhập hoặc dùng token cũ | Hệ thống | M |
| FR-06 | Quên mật khẩu / đặt lại mật khẩu qua email | Mọi vai trò | C |
| FR-07 | Xác thực email khi đăng ký | Guest | C |

### 5.2 Nhóm Candidate

| Mã | Yêu cầu | Ưu tiên |
| ----- | ----- | ----- |
| FR-08 | Xem và cập nhật thông tin cá nhân, hồ sơ nghề nghiệp (học vấn, kinh nghiệm, kỹ năng) | M |
| FR-09 | Upload CV (PDF/DOCX), xem danh sách CV, xóa CV, đặt CV mặc định | M |
| FR-10 | Ứng tuyển vào một tin bằng một CV đã upload, kèm thư giới thiệu (tùy chọn) | M |
| FR-11 | Mỗi ứng viên chỉ ứng tuyển **một lần** cho mỗi tin | M |
| FR-12 | Xem lịch sử ứng tuyển và trạng thái hiện tại, kèm lịch sử thay đổi trạng thái | M |
| FR-13 | Rút đơn ứng tuyển khi chưa ở trạng thái cuối | S |
| FR-14 | Xem lịch phỏng vấn của mình | S |
| FR-15 | Nhận và xem thông báo trong hệ thống (in-app) | S |
| FR-16 | Lưu việc làm yêu thích | C |
| FR-36 | Báo cáo tin tuyển dụng đang hiển thị công khai khi phát hiện vi phạm (mỗi ứng viên tối đa 1 lần/tin) | M |

### 5.3 Nhóm tìm kiếm việc làm (Guest và Candidate)

| Mã | Yêu cầu | Ưu tiên |
| ----- | ----- | ----- |
| FR-17 | Tìm kiếm tin theo từ khóa (tiêu đề, mô tả) | M |
| FR-18 | Lọc theo kỹ năng, địa điểm, mức lương, loại hình (full-time/part-time/intern), cấp độ | M |
| FR-19 | Sắp xếp (mới nhất, lương) và phân trang | M |
| FR-20 | Xem chi tiết tin và thông tin công ty. Chỉ hiển thị tin **đã được duyệt và đang mở** | M |

### 5.4 Nhóm Recruiter

| Mã | Yêu cầu | Ưu tiên |
| ----- | ----- | ----- |
| FR-21 | Tạo và cập nhật thông tin công ty (tên, mô tả, website, quy mô, địa chỉ, logo) | M |
| FR-22 | Tạo tin tuyển dụng (trạng thái ban đầu: Draft hoặc Pending) | M |
| FR-23 | Sửa, xóa mềm (soft delete) tin tuyển dụng của chính mình | M |
| FR-24 | Đóng tin tuyển dụng (ngừng nhận hồ sơ) | M |
| FR-25 | Xem danh sách ứng viên của từng tin, lọc theo trạng thái | M |
| FR-26 | Xem hồ sơ ứng viên và tải CV | M |
| FR-27 | Cập nhật trạng thái ứng tuyển theo workflow hợp lệ, có thể ghi chú | M |
| FR-28 | Tạo, sửa, hủy lịch phỏng vấn cho một đơn ứng tuyển | S |
| FR-29 | Gửi email thông báo khi đổi trạng thái hoặc có lịch phỏng vấn | S |
| FR-30 | Dashboard: số tin, số hồ sơ, tỷ lệ theo trạng thái, hồ sơ theo thời gian | S |

### 5.5 Nhóm Admin

| Mã | Yêu cầu | Ưu tiên |
| ----- | ----- | ----- |
| FR-31 | Xem danh sách, tìm kiếm, lọc người dùng (Candidate, Recruiter) | M |
| FR-32 | Khóa / mở khóa tài khoản | M |
| FR-33 | Duyệt, từ chối hoặc gỡ tin tuyển dụng (kèm lý do) | M |
| FR-34 | Xem Dashboard tổng quan (số người dùng, tin, đơn ứng tuyển) | S |
| FR-35 | Xem nhật ký hoạt động hệ thống (audit log) | S |
| FR-37 | Xem hàng đợi tin bị báo cáo và xử lý theo hướng gỡ tin (TAKEDOWN) hoặc bỏ qua báo cáo (DISMISS) | M |
| FR-38 | Xem danh sách công ty kèm số tin sạch, số vi phạm và bật/tắt trạng thái công ty tin cậy | M |

---

## 6. Quy tắc nghiệp vụ (Business Rules)

Các quy tắc này trở thành ràng buộc trong Database và logic trong service; người phụ trách module liên quan phải có test cho từng quy tắc.

| Mã | Quy tắc | Thực hiện ở |
| ----- | ----- | ----- |
| BR-01 | Email là duy nhất trong hệ thống | Unique index `users.email` |
| BR-02 | Mỗi ứng viên chỉ nộp một đơn cho một tin | Unique `(candidateId, jobId)` |
| BR-03 | Không ứng tuyển được tin đã đóng, hết hạn hoặc chưa duyệt | Kiểm tra trong `ApplicationsService` |
| BR-04 | Recruiter phải có thông tin công ty trước khi đăng tin | Kiểm tra trong `JobsService` |
| BR-05 | Không xóa cứng tin đã có đơn ứng tuyển | Soft delete (`deletedAt`) hoặc đóng tin |
| BR-06 | Tài khoản bị khóa: mọi refresh token bị vô hiệu | `AuthService` thu hồi token khi Admin khóa |
| BR-07 | Chỉ tạo lịch phỏng vấn khi đơn từ REVIEWING trở đi và chưa ở trạng thái cuối | Kiểm tra trong `InterviewsService` |
| BR-08 | Sửa nội dung quan trọng của tin đã APPROVED thì quay về PENDING để duyệt lại (ngoại trừ công ty tin cậy theo BR-09) | `JobsService.update` |
| BR-09 | Tin của công ty tin cậy (`isTrusted = true`) khi gửi duyệt hoặc sửa nội dung quan trọng tự động ở trạng thái `APPROVED` (`approvalSource = AUTO_TRUSTED`) | `JobsService` |
| BR-10 | Khi tin `APPROVED` có từ 3 người báo cáo khác nhau (`OPEN`), tin tự quay về `PENDING` (`hiddenByReportsAt`), `approvedAt = null`, công ty mất `isTrusted` | `JobReportsService.create` |
| BR-11 | Công ty trở thành tin cậy khi có ít nhất 3 tin sạch (`approvalSource = ADMIN`, `APPROVED`/`CLOSED`), `violationCount = 0` và `trustLocked = false` | `TrustService.evaluate` |

---

## 7. Phân công nhiệm vụ

Mỗi người làm cả Backend lẫn Frontend của module mình phụ trách. Ai cũng được review PR của người khác nên cả nhóm cùng hiểu toàn hệ thống.

| Thành viên | Phạm vi | Use case | FR | Độ khó |
| ----- | ----- | ----- | ----- | ----- |
| Tiến | Auth, RBAC, hạ tầng, audit log | UC01-04, UC25 | FR-01 đến 05, FR-35 | 4/5 |
| Nam | Company, Jobs, Search, Admin | UC05, 06, 13, 14, 15, 21, 22, 23 | FR-17 đến 24, FR-31 đến 33 | 3,5/5 |
| Oanh | Candidate, CV, Applications | UC07, 08, 09, 10, 11, 16, 17, 18 | FR-08 đến 13, FR-25 đến 27 | 4,5/5 |
| Thành | Interviews, Email, Notification, Dashboard | UC19, 20, 24, 26, 27, 12 | FR-14, 15, 28 đến 30, FR-34 | 4/5 |

### 7.1 Tiến: Auth, RBAC, hạ tầng

**Tuần đầu (làm trước để cả nhóm không bị chặn):**

* Tạo repo monorepo `/backend` và `/frontend`; cấu hình ESLint, Prettier, Husky.
* Viết `docker-compose.yml` (PostgreSQL + backend + frontend) để ai clone về cũng chạy bằng `docker compose up`.
* Tạo GitHub Actions chạy lint, test, build mỗi Pull Request; bảo vệ nhánh `main` và `develop`.
* Dựng khung NestJS: `ConfigModule` đọc `.env`, `PrismaService`, `ValidationPipe`, Exception Filter, Response Interceptor, Swagger.
* Viết một module mẫu hoàn chỉnh `users` để các thành viên làm theo.

**Auth và RBAC (UC01-04):**

* Băm mật khẩu bằng bcrypt hoặc argon2. Access token 15 phút, refresh token 7 ngày lưu hash trong DB, có rotation, gửi qua httpOnly cookie.
* Tạo `JwtAuthGuard`, `RolesGuard`, decorator `@Roles()` và `@CurrentUser()` để mọi module dùng lại.
* Cung cấp hàm thu hồi toàn bộ refresh token của một user (B gọi khi Admin khóa tài khoản).
* Rate limit đăng nhập (5 lần/phút/IP), cấu hình CORS và Helmet.

**Khung Frontend:** React Router, axios instance tự refresh token khi gặp 401, `ProtectedRoute` theo vai trò, layout chung, component dùng chung (Button, Table, Pagination, Form).

**Sau khi xong Auth:** audit log (UC25), review PR, viết test phân quyền chéo giữa các module, deploy.

### 7.2 Nam — Company, Jobs, Search, Admin

**Company (UC13):** Recruiter tạo và sửa thông tin công ty, quan hệ 1-1 với tài khoản Recruiter. Logo dùng `StorageService` chung do C dựng.

**Jobs (UC14, UC15):**

* Trạng thái tin: DRAFT, PENDING, APPROVED, CLOSED, REJECTED. Chỉ APPROVED mới hiển thị công khai.
* Xóa mềm bằng cột `deletedAt` (BR-05). Kiểm tra công ty đã có trước khi đăng tin (BR-04).
* Sửa nội dung quan trọng của tin đã APPROVED thì chuyển lại PENDING, trừ công ty tin cậy theo BR-09 (BR-08).
* Kiểm tra quyền sở hữu: Recruiter chỉ sửa, đóng tin của chính mình.

**Search và phân trang (UC05, UC06):**

* Một endpoint `GET /api/jobs` nhận `keyword, skills, location, salaryMin, salaryMax, jobType, level, sort, page, pageSize` (tối đa 50).
* Chỉ trả tin APPROVED và đang mở. Đánh index các cột lọc.
* Seed khoảng 10.000 tin để kiểm tra thời gian phản hồi dưới 500 ms.

**Admin (UC21, 22, 23):** danh sách và lọc người dùng; khóa/mở khóa (gọi hàm thu hồi token của A); duyệt hoặc từ chối tin kèm lý do. Phần này cần phối hợp với A.

### 7.3 Oanh — Candidate, CV, Applications

**Hồ sơ cá nhân (UC07):** học vấn, kinh nghiệm, kỹ năng; mỗi Candidate chỉ xem và sửa hồ sơ của mình.

**Upload CV (UC08):**

* Chỉ nhận PDF hoặc DOCX, tối đa 5 MB; kiểm tra loại file ở backend, không tin phần mở rộng do client gửi.
* Đổi tên file ngẫu nhiên, lưu ngoài thư mục public.
* Viết `StorageService` là interface, bản đầu lưu local; bản sau có thể đổi sang S3/R2.
* Tải xuống qua endpoint có kiểm quyền: chỉ chủ CV và Recruiter của tin mà ứng viên đã nộp đơn.

**Ứng tuyển và lịch sử (UC09, UC10):**

* Unique `(candidateId, jobId)` (BR-02); chỉ ứng tuyển tin APPROVED chưa đóng (BR-03).
* Mỗi lần đổi trạng thái ghi một dòng `ApplicationStatusHistory`: ai đổi, từ đâu sang đâu, lúc nào, ghi chú.

**Phía Recruiter (UC16, 17, 18):**

* Danh sách ứng viên theo tin, lọc theo trạng thái; kiểm tra tin đó thuộc Recruiter đang đăng nhập.
* Viết hàm `canTransition(from, to, actor)` chứa bảng chuyển trạng thái hợp lệ; mọi thay đổi trạng thái đi qua hàm này.
* Sau khi đổi trạng thái, gọi `NotificationService` của D.
* Unit test đầy đủ bảng chuyển trạng thái, gồm cả các trường hợp bị từ chối.

### 7.4 Thành — Interviews, Notification, Dashboard

**Đầu dự án (trong lúc chờ module Applications của C):**

* Dựng `MailService` bằng Nodemailer, dùng Mailtrap khi dev; viết template email cho đổi trạng thái và lịch phỏng vấn.
* Gửi email không chặn luồng chính; lỗi thì ghi log và retry đơn giản (UC27).
* Dựng `NotificationService` với hàm `notify(userId, type, payload)` để C và D cùng gọi.

**Khi C có Applications (UC19):**

* Tạo, sửa, hủy lịch phỏng vấn cho đơn từ REVIEWING trở đi và chưa ở trạng thái cuối (BR-07).
* Lưu thời gian dạng UTC, hiển thị theo múi giờ người dùng.
* Phối hợp C chốt: tạo lịch có tự chuyển đơn sang `INTERVIEW_SCHEDULED` hay không (quyết định ở Giai đoạn 2).

**Mở rộng:** UC26 (ứng viên xem lịch phỏng vấn), UC12 (thông báo in-app), UC20 và UC24 (Dashboard Recruiter và Admin, dùng truy vấn tổng hợp `groupBy` theo trạng thái và theo thời gian).

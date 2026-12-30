# Recruitment Management System

Nền tảng web kết nối nhà tuyển dụng và ứng viên, quản lý trọn quy trình từ đăng tin, nhận hồ sơ, đổi trạng thái đến phỏng vấn.

> Dự án nhóm 4 người, xây dựng bằng stack TypeScript thống nhất cho cả Frontend và Backend.

## Mục lục

- [Tính năng](#tính-năng)
- [Công nghệ sử dụng](#công-nghệ-sử-dụng)
- [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [Bắt đầu](#bắt-đầu)
- [Biến môi trường](#biến-môi-trường)
- [Scripts thường dùng](#scripts-thường-dùng)
- [API Docs](#api-docs)
- [Quy tắc nghiệp vụ](#quy-tắc-nghiệp-vụ)
- [Quy trình làm việc với Git](#quy-trình-làm-việc-với-git)
- [Thành viên](#thành-viên)
- [Tài liệu liên quan](#tài-liệu-liên-quan)

## Tính năng

### Vai trò người dùng

| Vai trò | Mô tả | Việc chính |
|---------|-------|-----------|
| Guest | Khách chưa đăng nhập | Xem, tìm kiếm việc làm; đăng ký, đăng nhập |
| Candidate | Người tìm việc | Quản lý hồ sơ và CV, ứng tuyển, theo dõi trạng thái |
| Recruiter | Đại diện công ty | Quản lý công ty, tin tuyển dụng, ứng viên, lịch phỏng vấn |
| Admin | Quản trị hệ thống | Quản lý tài khoản, duyệt tin, xem thống kê |

> Mỗi tài khoản Recruiter thuộc đúng một công ty. Gửi email là chức năng của hệ thống, không phải actor.

### Phạm vi tính năng

MVP ban đầu gồm **21 use case trong 27 use case cốt lõi**:

- **Auth:** đăng ký, đăng nhập, đăng xuất, làm mới token
- **Công ty & tin tuyển dụng:** quản lý công ty, tạo/sửa/xóa/đóng tin, tìm kiếm và lọc, xem chi tiết việc làm
- **Admin:** quản lý người dùng, khóa/mở khóa, duyệt/từ chối tin
- **Candidate:** hồ sơ cá nhân, upload CV, ứng tuyển, lịch sử ứng tuyển
- **Recruiter xử lý ứng viên:** danh sách ứng viên theo tin, xem hồ sơ và tải CV, cập nhật trạng thái
- **Phỏng vấn & thông báo:** quản lý lịch phỏng vấn, gửi thông báo qua email

Các use case mở rộng đã được triển khai gồm rút đơn, thông báo in-app, dashboard Recruiter/Admin, audit log, ứng viên xem lịch phỏng vấn, cùng tính năng công ty tin cậy và báo cáo tin vi phạm (UC28–29).

**Chưa triển khai:** đặt lại mật khẩu, xác thực email và lưu việc làm yêu thích (FR-06, FR-07, FR-16; các yêu cầu tùy chọn). Logo công ty hỗ trợ cả nhập URL (`http`/`https`) lẫn tải ảnh trực tiếp qua `StorageService` (PNG/JPEG/WebP/GIF ≤ 2 MB).

## Công nghệ sử dụng

| Lớp | Công nghệ |
|-----|-----------|
| Frontend | React + Vite, React Router, TanStack Query, React Hook Form + Zod, Tailwind CSS |
| Backend | NestJS |
| Database | PostgreSQL |
| ORM | Prisma |
| Auth | JWT access token (15 phút) + refresh token (7 ngày, httpOnly cookie, lưu hash trong DB) |
| API docs | Swagger (`@nestjs/swagger`) |
| File | Local disk, thông qua interface `StorageService` (có thể đổi sang S3/R2) |
| Email | Nodemailer + SMTP (Mailtrap khi dev) |
| Test | Jest + Supertest (BE), Vitest + Testing Library (FE) |
| DevOps | Git/GitHub, Docker + Docker Compose |

Cố ý không dùng microservices, Redis, message queue, GraphQL, Kubernetes vì không đem lại giá trị tương xứng ở quy mô này.

## Cấu trúc thư mục

```text
.
├── backend/
│   ├── prisma/              # Prisma schema (12 bảng, 9 enum) và 12 migrations
│   ├── scripts/             # Công cụ crawl/đồng bộ tin tuyển dụng
│   ├── src/                 # NestJS modules và ứng dụng backend
│   └── test/                # E2E tests (smoke test GET /health)
├── frontend/
│   ├── public/
│   ├── nginx.conf           # Cấu hình Nginx cho stage production
│   ├── Dockerfile           # Multi-stage: development (Vite) & production (Nginx)
│   └── src/                 # React app: api, components, features, pages
├── docs/                    # Đặc tả, hướng dẫn, phân công và báo cáo
├── .github/workflows/       # GitHub Actions CI
├── docker-compose.yml       # Môi trường phát triển local
└── docker-compose.prod.yml  # Cấu hình triển khai production
```

## Bắt đầu

### Yêu cầu

- Node.js 22
- npm
- Docker và Docker Compose
- Git

### Chạy toàn bộ bằng Docker (local)

```bash
# 1. Clone repo
git clone <repo-url>
cd <repo>

# 2. Tạo cấu hình local
cp .env.example .env

# 3. Khởi động database, backend và frontend
docker compose up --build
```

Backend container tự sinh Prisma Client và áp dụng migrations khi khởi động.

### Chạy backend/frontend ngoài Docker

```bash
# Từ thư mục gốc: tạo .env cho Docker PostgreSQL và chỉ khởi động database
cp .env.example .env
docker compose up -d db

# Backend (mở terminal)
cp backend/.env.example backend/.env
# Sửa DATABASE_URL trong backend/.env theo thông tin PostgreSQL local
cd backend
npm ci
npx prisma migrate dev
npm run start:dev
```

```bash
# Frontend (mở terminal khác; Vite proxy /api tới backend localhost:3000)
cd frontend
npm ci
npm run dev
```

### Địa chỉ mặc định

| Dịch vụ | URL |
|---------|-----|
| Frontend | http://localhost:5173 |
| Backend API | http://localhost:3000 |
| Swagger | http://localhost:3000/api/docs *(chỉ bật ngoài `production`)* |
| Health check | http://localhost:3000/health |

## Biến môi trường

Khi chạy toàn bộ bằng Docker, sao chép `.env.example` ở thư mục gốc thành `.env`. Khi chạy backend trực tiếp, sao chép `backend/.env.example` thành `backend/.env`.

| Biến | Ý nghĩa |
|------|---------|
| `DATABASE_URL` | Chuỗi kết nối PostgreSQL |
| `JWT_ACCESS_SECRET` | Khóa ký access token (tối thiểu 32 ký tự) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Cấu hình email (Mailtrap khi dev; `SMTP_FROM` bắt buộc khi bật SMTP) |
| `CORS_ORIGINS` | Danh sách origin frontend được phép gọi API, phân tách bằng dấu phẩy |
| `TRUST_PROXY` | Bật `true` khi chạy sau reverse proxy (Nginx, Cloudflare...) |
| `STORAGE_DIR` | Thư mục lưu trữ file cục bộ (mặc định `uploads`) |
| `TRUST_CLEAN_JOB_THRESHOLD` | Số tin sạch tối thiểu để tự cấp trạng thái công ty tin cậy |
| `REPORT_AUTO_HIDE_THRESHOLD` | Số báo cáo mở cần có để tự ẩn tin |

> Không bao giờ commit file `.env`. Chỉ commit `.env.example`.

## Scripts thường dùng

### Backend

```bash
npm run start:dev          # chạy dev, tự reload
npm run build              # build production
npm run lint               # kiểm tra lint
npm run test               # unit test (Jest)
npm run test:e2e           # test end-to-end (Supertest)
npx prisma migrate dev     # tạo/áp dụng migration
npx prisma generate        # sinh lại Prisma Client
npx prisma studio          # giao diện xem dữ liệu
```

### Frontend

```bash
npm run dev                # chạy dev
npm run build              # build production
npm run lint               # kiểm tra lint
npm run test               # test (Vitest)
```

## API Docs

Khi backend đang chạy ngoài môi trường `production`, truy cập Swagger tại `/api/docs` để xem toàn bộ endpoint và thử trực tiếp.

## Kiểm thử & CI

GitHub Actions (`.github/workflows/ci.yml`) chạy 3 job cho mỗi push/PR: `backend-ci` (lint, unit test, build), `backend-e2e` (PostgreSQL 16 + `prisma migrate deploy` + `npm run test:e2e`), và `frontend-ci` (lint, test, build).

- **Backend unit tests (Jest):** 26 suites / 304 tests.
- **Frontend tests (Vitest):** 14 files / 47 tests.

## Quy tắc nghiệp vụ

| Mã | Quy tắc |
|----|---------|
| BR-01 | Email là duy nhất trong hệ thống |
| BR-02 | Mỗi ứng viên chỉ nộp một đơn cho một tin |
| BR-03 | Không ứng tuyển được tin đã đóng, hết hạn hoặc chưa duyệt |
| BR-04 | Recruiter phải có thông tin công ty trước khi đăng tin |
| BR-05 | Không xóa cứng tin đã có đơn ứng tuyển (soft delete hoặc đóng tin) |
| BR-06 | Tài khoản bị khóa: mọi refresh token bị vô hiệu |
| BR-07 | Chỉ tạo lịch phỏng vấn khi đơn ở `REVIEWING` hoặc `INTERVIEW_SCHEDULED` (không ở `APPLIED`, `OFFERED` hoặc trạng thái kết thúc); các lịch active cách nhau tối thiểu 60 phút |
| BR-08 | Sửa nội dung quan trọng của tin đã APPROVED thì quay về PENDING để duyệt lại, trừ công ty tin cậy theo BR-09 |
| BR-09 | Tin của công ty tin cậy được tự động duyệt khi gửi duyệt hoặc sửa nội dung quan trọng |
| BR-10 | Đủ ngưỡng báo cáo mở từ các ứng viên khác nhau thì tin tự ẩn để Admin xem xét |
| BR-11 | Công ty đạt ngưỡng tin sạch, không có vi phạm và không bị khóa có thể được tự cấp trạng thái tin cậy |

## Quy trình làm việc với Git

- `main`: **không động vào**. Chỉ merge `develop` → `main` khi hoàn thành sản phẩm cuối cùng.
- `develop`: nhánh tích hợp, chỉ nhận code qua Pull Request từ nhánh feature sau khi đã kiểm tra.
- Mỗi tính năng làm trên nhánh riêng `feature/<module>-<mô-tả>` (hoặc `fix/...`) tách từ `develop`, push lên chính nhánh đó.
- Commit theo Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`...).
- Mỗi PR cần ít nhất 1 người review.

Quy trình Git tham khảo [TEAM_GUIDE_1.md](./docs/TEAM_GUIDE_1.md) (tài liệu bàn giao ban đầu; các trạng thái công việc trong đó mang tính lịch sử).

## Thành viên

| Thành viên | Phạm vi |
|------------|---------|
| Tiến | Auth, RBAC, hạ tầng, audit log |
| Nam | Company, Jobs, Search, Admin |
| Oanh | Candidate, CV, Applications |
| Thành | Interviews, Email, Notification, Dashboard |

## Tài liệu liên quan

- [TÀI_LIỆU_TỔNG_HỢP_DỰ_ÁN.md](./docs/T%C3%80I_LI%E1%BB%86U_T%E1%BB%94NG_H%E1%BB%A2P_D%E1%BB%B0_%C3%81N.md): tổng quan, Tech Stack, Use Case (UC01–29), FR, Business Rules và phân công nhiệm vụ
- [Bieu-do-va-API-tin-cay-bao-cao.md](./docs/Bieu-do-va-API-tin-cay-bao-cao.md): biểu đồ và đặc tả API cơ chế công ty tin cậy & báo cáo vi phạm
- [giam-tai-duyet-tin-giai-phap-1-5.md](./docs/giam-tai-duyet-tin-giai-phap-1-5.md): thiết kế giải pháp giảm tải duyệt tin
- [NOTIFICATIONS.md](./docs/NOTIFICATIONS.md): kiến trúc thông báo email & in-app
- [Kich-ban-demo-tin-cay-bao-cao.md](./docs/Kich-ban-demo-tin-cay-bao-cao.md): kịch bản demo luồng tin cậy & báo cáo
- [TEAM_GUIDE_1.md](./docs/TEAM_GUIDE_1.md): tài liệu bàn giao ban đầu, quy ước code và quy tắc Git

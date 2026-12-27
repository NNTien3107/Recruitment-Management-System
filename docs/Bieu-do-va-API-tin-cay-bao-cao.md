# Biểu đồ và API: Công ty tin cậy & Báo cáo tin vi phạm

Tài liệu tổng hợp biểu đồ nghiệp vụ, ERD và danh sách API cho **UC14 (cập nhật)**, **UC23 (cập nhật)**, **UC28** và **UC29** (BR-09, BR-10, BR-11).

---

## 1. Biểu đồ trạng thái (State Diagrams)

### 1.1 Vòng đời trạng thái tin cậy của công ty (`Company.isTrusted`)

```mermaid
stateDiagram-v2
    [*] --> ChuaTinCay: Công ty tạo mới
    ChuaTinCay --> TinCay: Đủ 3 tin sạch và violationCount = 0 (BR-11)
    ChuaTinCay --> TinCay: Admin bật tin cậy thủ công
    TinCay --> ChuaTinCay: Đủ 3 báo cáo làm tin tự ẩn (BR-10)
    TinCay --> ChuaTinCay: Admin từ chối hoặc gỡ tin (violationCount + 1)
    TinCay --> KhoaTinCay: Admin tắt tin cậy thủ công (trustLocked = true)
    ChuaTinCay --> TinCay: Admin bỏ qua báo cáo, tính lại đủ điều kiện
    KhoaTinCay --> TinCay: Admin bật tin cậy thủ công lại
```

### 1.2 Vòng đời trạng thái tin tuyển dụng (`JobStatus`)

```mermaid
stateDiagram-v2
    [*] --> DRAFT: Recruiter tạo nháp
    [*] --> PENDING: Recruiter gửi duyệt (công ty chưa tin cậy)
    [*] --> APPROVED: Recruiter gửi duyệt (công ty tin cậy, BR-09)

    DRAFT --> PENDING: Gửi duyệt (chưa tin cậy)
    DRAFT --> APPROVED: Gửi duyệt (tin cậy, AUTO_TRUSTED)

    PENDING --> APPROVED: Admin duyệt (ADMIN) hoặc bỏ qua báo cáo tự ẩn
    PENDING --> REJECTED: Admin từ chối hoặc gỡ tin (takedown)

    APPROVED --> PENDING: Sửa nội dung quan trọng (chưa tin cậy, BR-08)
    APPROVED --> PENDING: Đủ 3 người báo cáo khác nhau (BR-10)
    APPROVED --> REJECTED: Admin gỡ tin (takedown)
    APPROVED --> CLOSED: Recruiter đóng tin (UC15)

    REJECTED --> PENDING: Sửa và gửi lại (chưa tin cậy)
    REJECTED --> APPROVED: Sửa và gửi lại (tin cậy, BR-09)
```

---

## 2. Biểu đồ tuần tự (Sequence Diagrams)

### 2.1 UC14 & UC23 — Gửi duyệt tự động (BR-09) và Cấp tin cậy tự động (BR-11)

```mermaid
sequenceDiagram
    actor R as Recruiter
    actor A as Admin
    participant JS as JobsService
    participant AS as AdminService
    participant TS as TrustService
    participant DB as PostgreSQL
    participant NS as NotificationService
    participant AU as AuditService

    Note over R,AU: Luồng 1 - Recruiter tạo hoặc gửi duyệt tin (UC14, BR-09)
    R->>JS: POST /api/jobs hoặc PATCH /api/jobs/:id/submit
    JS->>DB: Đọc Company (isTrusted)
    alt company.isTrusted == true
        JS->>DB: Lưu Job (status=APPROVED, approvalSource=AUTO_TRUSTED)
        JS->>AU: Ghi log JOB_AUTO_APPROVED
        JS->>NS: Gửi thông báo JOB_AUTO_APPROVED
    else company.isTrusted == false
        JS->>DB: Lưu Job (status=PENDING)
    end
    JS-->>R: Trả kết quả tin tuyển dụng

    Note over R,AU: Luồng 2 - Admin duyệt tin và đánh giá tin cậy (UC23, BR-11)
    A->>AS: PATCH /api/admin/jobs/:id/approve
    AS->>DB: Transaction: cập nhật Job (APPROVED, approvalSource=ADMIN)
    AS->>TS: evaluate(companyId, tx)
    TS->>DB: Đếm tin sạch (approvalSource=ADMIN, APPROVED/CLOSED)
    alt Đủ >= 3 tin sạch và violationCount = 0 và trustLocked = false
        TS->>DB: Cập nhật Company (isTrusted=true, trustedAt=now)
        TS->>NS: Gửi thông báo COMPANY_TRUST_GRANTED
    end
    AS->>AU: Ghi log JOB_APPROVED (và COMPANY_TRUST_GRANTED nếu được cấp)
    AS-->>A: Trả kết quả duyệt tin
```

### 2.2 UC28 — Ứng viên báo cáo tin vi phạm và tự ẩn (BR-10)

```mermaid
sequenceDiagram
    actor C as Candidate
    participant JRC as JobReportsController
    participant JRS as JobReportsService
    participant DB as PostgreSQL
    participant NS as NotificationService
    participant AU as AuditService

    C->>JRC: POST /api/jobs/:id/report (Throttle: 10 req/h)
    JRC->>JRS: create(jobId, reporterId, dto)
    JRS->>DB: Kiểm tra Job tồn tại, APPROVED, chưa hết hạn
    JRS->>DB: Transaction: tạo JobReport (OPEN), unique (jobId, reporterId)
    JRS->>DB: Đếm số JobReport OPEN của jobId
    alt openReportCount >= 3 (REPORT_AUTO_HIDE_THRESHOLD)
        JRS->>DB: Cập nhật Job (PENDING, approvedAt=null, hiddenByReportsAt=now)
        JRS->>DB: Cập nhật Company (isTrusted=false)
        JRS->>NS: Gửi thông báo JOB_HIDDEN_BY_REPORTS cho Recruiter
        JRS->>AU: Ghi log COMPANY_TRUST_REVOKED (trigger=REPORT_AUTO_HIDE)
    end
    JRS-->>C: 201 Created (không tiết lộ tổng số báo cáo)
```

### 2.3 UC29 — Admin xử lý báo cáo tin vi phạm

```mermaid
sequenceDiagram
    actor A as Admin
    participant JRS as JobReportsService
    participant AS as AdminService
    participant TS as TrustService
    participant DB as PostgreSQL
    participant NS as NotificationService
    participant AU as AuditService

    A->>JRS: POST /api/admin/jobs/:id/reports/resolve (TAKEDOWN hoặc DISMISS)
    alt action == TAKEDOWN
        JRS->>AS: executeTakedownInTransaction(tx, job, reason, adminId)
        AS->>DB: Job -> REJECTED, JobReport OPEN -> RESOLVED, violationCount + 1, isTrusted = false
        AS->>NS: Gửi thông báo JOB_TAKEN_DOWN (và COMPANY_TRUST_REVOKED nếu đang tin cậy)
        JRS->>AU: Ghi log JOB_TAKEN_DOWN (và COMPANY_TRUST_REVOKED nếu mất tin cậy)
    else action == DISMISS
        JRS->>DB: JobReport OPEN -> DISMISSED
        opt Tin đang bị tự ẩn (hiddenByReportsAt != null và PENDING)
            JRS->>DB: Khôi phục Job -> APPROVED, xóa hiddenByReportsAt
            JRS->>TS: evaluate(companyId, tx)
            opt Được cấp lại tin cậy
                JRS->>AU: Ghi log COMPANY_TRUST_GRANTED (trigger=REPORT_DISMISSED)
            end
        end
    end
    JRS-->>A: Trả kết quả xử lý báo cáo
```

---

## 3. Sơ đồ quan hệ dữ liệu (ERD) — Cập nhật bảng `job_reports`

Hệ thống gồm 12 bảng trong PostgreSQL (`users`, `companies`, `jobs`, `job_reports`, `refresh_tokens`, `notifications`, `candidate_profiles`, `cvs`, `applications`, `application_status_histories`, `interviews`, `audit_logs`). Phần mở rộng tập trung vào bảng `job_reports` và các cột mới trên `companies`, `jobs`:

```mermaid
erDiagram
    users ||--o| companies : "owns (ownerId)"
    users ||--o{ job_reports : "reports (reporterId)"
    users ||--o{ job_reports : "resolves (resolvedById)"
    companies ||--o{ jobs : "posts (companyId)"
    jobs ||--o{ job_reports : "receives (jobId)"
    jobs ||--o{ applications : "has (jobId)"

    companies {
        string id PK
        string ownerId FK
        string name
        boolean isTrusted
        datetime trustedAt
        boolean trustLocked
        int violationCount
    }

    jobs {
        string id PK
        string companyId FK
        string title
        JobStatus status
        ApprovalSource approvalSource
        datetime approvedAt
        datetime hiddenByReportsAt
        datetime deletedAt
    }

    job_reports {
        string id PK
        string jobId FK
        string reporterId FK
        ReportReason reason
        string description
        ReportStatus status
        string resolvedById FK
        datetime resolvedAt
        datetime createdAt
    }
```

Ràng buộc quan trọng trên `job_reports`:
- `@@unique([jobId, reporterId])`: mỗi ứng viên chỉ báo cáo một tin tối đa 1 lần.
- `@@index([jobId, status])`, `@@index([status, createdAt])`: tối ưu truy vấn hàng đợi báo cáo cho Admin.

---

## 4. Bảng tổng hợp Endpoint API mới & cập nhật

| Method & Path | Phân quyền | Mô tả |
|---|---|---|
| `POST /api/jobs/:id/report` | `@Auth(CANDIDATE)`, `@Throttle(10/h)` | Ứng viên báo cáo tin vi phạm (`reason`, `description?`), kích hoạt BR-10 khi đạt ngưỡng |
| `GET /api/admin/reports` | `@Auth(ADMIN)` | Hàng đợi tin có báo cáo gom theo tin (lọc `status`, `keyword`, phân trang) |
| `POST /api/admin/jobs/:id/reports/resolve` | `@Auth(ADMIN)` | Xử lý báo cáo theo hướng `TAKEDOWN` (bắt buộc `reason`) hoặc `DISMISS` |
| `PATCH /api/admin/jobs/:id/takedown` | `@Auth(ADMIN)` | Gỡ tin `APPROVED` hoặc `PENDING` thành `REJECTED` kèm lý do |
| `GET /api/admin/companies` | `@Auth(ADMIN)` | Danh sách công ty kèm `isTrusted`, `trustLocked`, `violationCount`, `cleanJobCount` |
| `PATCH /api/admin/companies/:id/trust` | `@Auth(ADMIN)` | Bật trạng thái công ty tin cậy (`isTrusted = true`, `trustLocked = false`) |
| `PATCH /api/admin/companies/:id/untrust` | `@Auth(ADMIN)` | Tắt trạng thái công ty tin cậy (`isTrusted = false`, `trustLocked = true`) |
| `POST /api/jobs`, `PATCH /api/jobs/:id`, `PATCH /api/jobs/:id/submit` | `@Auth(RECRUITER)` | Cập nhật nhánh BR-09 tự động duyệt với công ty tin cậy |
| `PATCH /api/admin/jobs/:id/approve`, `reject` | `@Auth(ADMIN)` | Cập nhật `approvalSource = ADMIN`, `TrustService.evaluate`, tăng `violationCount` |
| `GET /api/admin/jobs` | `@Auth(ADMIN)` | Trả thêm `approvalSource`, `hiddenByReportsAt`, số lượng báo cáo `OPEN` |

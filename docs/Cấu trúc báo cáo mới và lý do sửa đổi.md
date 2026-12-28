# Cấu trúc báo cáo mới và lý do sửa đổi

> Tài liệu này tổng hợp **cấu trúc mục lục báo cáo mới**, **cấu trúc thư mục dự án Overleaf đề xuất** và **lý do chi tiết của từng thay đổi**, được xây dựng trên cơ sở đối chiếu giữa:
> 1. Báo cáo mẫu giảng viên gửi (`Nhom12_IT4931_BaoCao.pdf` – 54 trang).
> 2. Dàn ý dự kiến ban đầu (`Cấu trúc báo cáo.md`).
> 3. Bản thảo đang viết trên Overleaf (`Recruiment_management-system/main.tex` – 1.133 dòng).

---

## 1. Tỷ trọng mục tiêu theo báo cáo mẫu & yêu cầu giảng viên

| Phần / Chương | Báo cáo mẫu (54 trang) | Mục tiêu đề xuất cho đồ án | Mục đích chính |
|---|---:|---:|---|
| **Phần đầu báo cáo** | 11 trang | ~6–8 trang | Bìa, Lời mở đầu, Mục lục, Danh mục Hình/Bảng/Từ viết tắt, Bảng phân công dự án. |
| **Chương 1.** Tổng quan đề tài | ~10% (4 trang) | ~10% | Đặt bài toán, mục tiêu, phạm vi (đã làm / chưa làm) và bố cục. |
| **Chương 2.** Cơ sở lý thuyết & công nghệ | ~13% (5 trang) | ~12–15% | Trình bày ngắn gọn nền tảng dùng trực tiếp trong thiết kế (có trích dẫn). |
| **Chương 3.** Phân tích yêu cầu & thiết kế | ~38.5% (15 trang) | **~40–45%** | **Trọng tâm báo cáo**: yêu cầu, Use Case, kiến trúc, ERD, state/sequence, bảo mật. |
| **Chương 4.** Triển khai, kiểm thử & đánh giá | ~31% (12 trang) | ~25–30% | Môi trường, **toàn bộ ảnh giao diện thật**, kết quả kiểm thử và đánh giá yêu cầu. |
| **Chương 5.** Kết luận & hướng phát triển | ~7.5% (3 trang) | ~7–8% | Kết quả đạt được, hạn chế và hướng phát triển đối ứng 1–1. |
| **Tài liệu tham khảo & Phụ lục** | 4 trang (2 Phụ lục) | 3 Phụ lục gọn | Chuẩn IEEE có `\cite{}`; chứa bảng tra cứu dài (Schema, REST API, Danh sách test). |

---

## 2. Cấu trúc mục lục báo cáo mới (đề xuất cho `main.tex`)

### Phần đầu báo cáo (Đánh số trang La Mã `i, ii, ...`)
1. **Trang bìa** *(điền đủ tên trường, khoa, học phần, GVHD, họ tên đầy đủ + MSSV cả 4 thành viên Tiến, Nam, Oanh, Thành, địa điểm & thời gian)*.
2. **Lời mở đầu** *(gọn ~1 trang gồm 3 đoạn: bối cảnh → tóm tắt hệ thống & kết quả chính → bố cục 5 chương; tách riêng trang Lời cảm ơn / Cam đoan nếu trường bắt buộc)*.
3. **Mục lục** *(có đủ dòng Danh mục hình vẽ, Danh mục bảng biểu, Danh mục từ viết tắt, Bảng phân công công việc)*.
4. **Danh mục hình vẽ** *(tách trang riêng, thêm `\addcontentsline`)*.
5. **Danh mục bảng biểu** *(tách trang riêng, thêm `\addcontentsline`)*.
6. **Danh mục từ viết tắt** *(dạng bảng 2 cột sắp A–Z)*.
7. **Bảng phân công công việc nhóm** *(chỉ đặt 1 lần tại đây, gồm 4 cột: `STT | Thành viên (Họ tên & MSSV) | Phần việc chính | Nhiệm vụ cụ thể theo module/UC/FR/BR`)*.

---

### Chương 1. Tổng quan đề tài *(rút từ 6 mục xuống 3 mục)*
> *Đoạn dẫn nhập chương (3–4 câu).*
- **1.1 Bối cảnh và lý do chọn đề tài**
  - Thực trạng quản lý tuyển dụng rời rạc và bài toán cân bằng giữa chất lượng tin đăng với khối lượng duyệt tin của Admin.
- **1.2 Mục tiêu và phạm vi hệ thống**
  - Mục tiêu chức năng & chất lượng (tóm lược ngắn 4 nhóm người dùng ở mức tổng quan, không lặp chi tiết phân quyền của Chương 3).
  - **Bảng 1.1: Tổng quan quy mô và phạm vi hệ thống** (29 UC đã triển khai, 35/38 FR, 11/11 BR, 12 bảng CSDL, 281 BE + 42 FE tests; tách rõ 3 tính năng chưa triển khai: FR-06, FR-07, FR-16).
  - Giới hạn phạm vi và phương pháp thực hiện (viết thành 1–2 đoạn ngắn gọn).
- **1.3 Đóng góp chính và bố cục báo cáo**
  - Tóm tắt 3–4 đóng góp kỹ thuật chính của sản phẩm.
  - Khái quát nội dung từ Chương 2 đến Chương 5.

---

### Chương 2. Cơ sở lý thuyết và công nghệ nền tảng *(rút từ 6 mục xuống 5 mục, có trích dẫn `\cite{}`)*
> *Đoạn mở chương nối từ Chương 1.*
- **2.1 Cơ sở phân tích và thiết kế hệ thống** *(Actor, Use Case, FR/NFR/BR, các sơ đồ UML sử dụng trong báo cáo)*.
- **2.2 Kiến trúc ứng dụng web và REST API** *(Client–Server, React/Vite SPA, NestJS Modular Monolith, Controller–Service–ORM, Swagger)*.
- **2.3 Xác thực và phân quyền** *(JWT Access/Refresh Token, Cookie `httpOnly`, Argon2, RBAC)*.
- **2.4 Cơ sở dữ liệu quan hệ và giao dịch** *(PostgreSQL, ACID, ràng buộc toàn vẹn, GIN/Composite Index, Prisma ORM)*.
- **2.5 Lưu trữ tệp, thông báo bất đồng bộ và triển khai** *(StorageService, kiểm tra magic bytes, SMTP/Nodemailer theo mẫu Transactional Outbox, Docker Compose)*.
> *Đoạn chốt chương dẫn sang Chương 3.*

---

### Chương 3. Phân tích yêu cầu và thiết kế hệ thống *(trọng tâm 40–45%, tinh gọn từ 11 mục xuống 7 mục)*
> *Đoạn mở chương nối từ Chương 2.*
- **3.1 Actor, phân quyền và đặc tả yêu cầu**
  - **3.1.1 Tác nhân và ma trận phân quyền** *(Bảng định nghĩa 4 Actor + quyền nghiệp vụ tổng quan)*.
  - **3.1.2 Yêu cầu chức năng (FR-01 đến FR-38)** *(Thống nhất cột `Mã FR | Mô tả | Mã UC | Actor / Module | Trạng thái` cho tất cả nhóm, **gỡ tên thành viên** khỏi tiêu đề bảng)*.
  - **3.1.3 Yêu cầu phi chức năng (NFR)** *(Bảo mật, toàn vẹn, hiệu năng, khả năng bảo trì/triển khai)*.
  - **3.1.4 Quy tắc nghiệp vụ (BR-01 đến BR-11)** *(Bảng tổng hợp 11 BR, nơi thực thi và cách kiểm chứng)*.
- **3.2 Mô hình hóa Use Case**
  - **Hình 3.1: Sơ đồ Use Case tổng thể toàn hệ thống** *(bổ sung sơ đồ thật)*.
  - Bảng danh mục 29 Use Case *(bỏ cột "Phụ trách" để tránh lộ ghép bài, hoặc chỉ giữ 5 cột kỹ thuật)*.
  - Đặc tả 6 nhóm Use Case tiêu biểu (Auth, Search, Recruiter Jobs, Candidate Apply, Interview/Notification, Admin Trust & Report).
- **3.3 Thiết kế kiến trúc tổng thể và tổ chức mã nguồn**
  - **Hình 3.2: Sơ đồ kiến trúc tổng thể hệ thống** *(React/Vite → NestJS Modules/Pipeline → Prisma/PostgreSQL + SMTP + StorageService)*.
  - Đường ống xử lý Request (Helmet, CORS, Cookie, Context, Throttle, ValidationPipe, Guards, Interceptor, Filter).
  - Lý do lựa chọn kiến trúc **Modular Monolith** thay vì Microservices *(gộp từ mục 2.6 cũ về đúng 1 chỗ tại đây)*.
  - **Bảng tổ chức mã nguồn** (`backend/src/*`, `frontend/src/*`) ánh xạ thẳng từ kiến trúc sang thư mục code *(bỏ tên thành viên trong ngoặc)*.
- **3.4 Thiết kế cơ sở dữ liệu**
  - **Hình 3.3: Sơ đồ thực thể – quan hệ (ERD) 12 bảng dữ liệu** *(bổ sung sơ đồ ERD thật)*.
  - Phân tích các thiết kế cốt lõi: **9 kiểu liệt kê (Enum)** *(sửa lỗi ghi nhầm 8)*, ràng buộc toàn vẹn (`UNIQUE`, `Restrict`/`Cascade`, soft delete `deletedAt`, khóa dòng `FOR UPDATE`), và chiến lược đánh chỉ mục (`GIN` trên `skills`, composite index trên `jobs` & `notifications`).
  - *(Bảng chi tiết từng thuộc tính của 12 bảng đẩy sang **Phụ lục A** hoặc giữ gọn bảng tóm tắt).*
- **3.5 Thiết kế quy trình nghiệp vụ và máy trạng thái**
  - **3.5.1 Xác thực, xoay vòng Refresh Token và khóa tài khoản** *(kèm **Hình 3.4: Sequence Diagram Auth**)*.
  - **3.5.2 Vòng đời tin tuyển dụng (`JobStatus`)** *(kèm **Hình 3.5: State Diagram Tin tuyển dụng** + bảng điều kiện chuyển)*.
  - **3.5.3 Vòng đời đơn ứng tuyển (`ApplicationStatus`)** *(kèm **Hình 3.6: State Diagram Đơn ứng tuyển** + bảng phân quyền chuyển trạng thái)*.
  - **3.5.4 Quy trình phỏng vấn và thông báo bất đồng bộ** *(kèm **Hình 3.7: Sequence Diagram Phỏng vấn & Outbox Email**)*.
  - **3.5.5 Cơ chế công ty tin cậy và xử lý báo cáo vi phạm (BR-09, BR-10, BR-11)** *(kèm **Hình 3.8: Sequence/Activity Diagram Tự ẩn & Xử lý báo cáo**)*.
  - *(Khuyến nghị thêm 1 sơ đồ **Truy vết vòng đời End-to-End** của 1 đơn ứng tuyển hoặc 1 tin bị báo cáo xuyên suốt UI → API → DB → Notification giống Hình 3.5 bài mẫu).*
- **3.6 Thiết kế API và bảo mật hệ thống**
  - Quy ước REST API (`/api`, chuẩn phản hồi `ResponseInterceptor`, mã lỗi `AllExceptionsFilter`, DTO Validation, phân trang, Swagger) — *Bảng liệt kê đầy đủ tất cả endpoint đẩy sang **Phụ lục B***.
  - Thiết kế bảo mật đa lớp: JWT/Argon2/Refresh rotation, RBAC đồng bộ DB, bảo vệ CV (magic bytes, lưu ngoài public, stream tải có kiểm tra quyền sở hữu), chống lạm dụng báo cáo (`@Throttle` 10 lượt/giờ, `FOR UPDATE`), Audit Log che metadata nhạy cảm.
- **3.7 Thiết kế luồng điều hướng giao diện (UI Navigation Flow)**
  - Sơ đồ điều hướng (`Sitemap / Navigation Flow`) theo 4 vùng vai trò (Public, Candidate, Recruiter, Admin) và xử lý trạng thái UI (loading, empty, validation, error).
  - *(Không đặt ảnh chụp màn hình sản phẩm thật ở đây — chuyển toàn bộ về Chương 4.2).*
> *Đoạn chốt chương dẫn sang Chương 4 (bỏ mục 3.11 riêng).*

---

### Chương 4. Triển khai, kiểm thử và đánh giá *(tinh gọn thành 3 mục lớn như bài mẫu)*
> *Đoạn mở chương nối từ Chương 3.*
- **4.1 Môi trường và quy trình triển khai**
  - Bảng phiên bản công nghệ & cấu hình môi trường thực tế (Node.js 22, PostgreSQL 16, Docker Compose local vs. file prod tham chiếu).
  - Quy trình khởi chạy & migrate cơ sở dữ liệu *(chỉ viết 1 lần tại đây, bỏ bản sao ở Phụ lục C)*.
  - **Hình 4.1: Minh chứng khởi chạy môi trường cục bộ** *(Docker Compose / Swagger / Health check)*.
- **4.2 Giao diện ứng dụng và kết quả hiện thực**
  - Tóm tắt ngắn các điểm nhấn hiện thực nổi bật ở Backend & Frontend *(gỡ tên thành viên trong ngoặc, tránh lặp lại những gì đã nêu ở Chương 3)*.
  - **Toàn bộ ảnh chụp màn hình sản phẩm thật** gom theo 4 nhóm vai trò dùng `subcaption` `(a), (b), (c)`:
    - **Hình 4.2:** Giao diện Công khai & Xác thực (`/login`, `/jobs`, `/jobs/:id`).
    - **Hình 4.3:** Giao diện Ứng viên (Quản lý CV, Ứng tuyển/Lịch sử, Báo cáo tin, Lịch phỏng vấn/Thông báo).
    - **Hình 4.4:** Giao diện Nhà tuyển dụng (Hồ sơ công ty, Quản lý tin, Xử lý ứng viên, Lịch phỏng vấn & Dashboard).
    - **Hình 4.5:** Giao diện Quản trị viên (Duyệt tin, Công ty tin cậy, Hàng đợi báo cáo `/admin/reports`, Người dùng & Audit Log).
- **4.3 Kế hoạch, kết quả kiểm thử và đánh giá**
  - **4.3.1 Chiến lược và kết quả kiểm thử tự động (Lint, Build, Unit & Integration)**
    - Bảng kết quả lint/build/test thống nhất trên commit nộp bài *(bỏ 2 dòng tách riêng "phần Oanh"; bỏ câu nhắc nội bộ về e2e)* + **Hình 4.6: Minh chứng chạy kiểm thử tự động (281/281 BE, 42/42 FE) & CI**.
  - **4.3.2 Kiểm thử chức năng, phân quyền và quy tắc nghiệp vụ (BR-01..BR-11)**
    - Bảng tổng hợp các ca kiểm thử trọng tâm với mã chuẩn theo chức năng (`TC-AUTH-01`, `TC-JOB-01`, `TC-APP-01`, `TC-REP-01`, `TC-INT-01`...) + **Hình 4.7: Minh chứng kiểm soát phân quyền RBAC / API** *(chuyển từ Hình 3.3 cũ sang đây)*.
  - **4.3.3 Đánh giá hiệu năng và chỉ mục truy vấn**
    - *(Khuyến nghị chạy `EXPLAIN ANALYZE` trên PostgreSQL chứng minh truy vấn tìm kiếm sử dụng GIN/Composite Index thay vì Seq Scan và/hoặc đo thời gian phản hồi thực tế của endpoint `/api/jobs` thay vì chỉ ghi "chưa đo")*.
  - **4.3.4 Đánh giá mức độ đáp ứng yêu cầu và ma trận truy vết**
    - Ma trận hoàn thành FR/UC (`35/38 FR`, `29/29 UC`, `11/11 BR`) và **Bảng truy vết đầy đủ `FR/BR → UC → Module/API → Bảng dữ liệu → Tệp kiểm thử`** *(chuyển từ 3.11 cũ sang đây để nối trực tiếp với bằng chứng test)*.
> *Đoạn chốt chương dẫn sang Chương 5 (bỏ mục 4.5 riêng).*

---

### Chương 5. Kết luận và hướng phát triển *(rút từ 4 mục xuống 3 mục)*
- **5.1 Kết quả đạt được** *(tổng hợp các thành tựu đã kiểm chứng bằng số liệu)*.
- **5.2 Hạn chế của hệ thống** *(phân nhóm rõ: chức năng chưa triển khai, giới hạn nghiệp vụ, giới hạn vận hành & kiểm thử)*.
- **5.3 Hướng phát triển** *(ánh xạ trực tiếp 1–1 giải quyết từng hạn chế ở mục 5.2, sắp theo mức ưu tiên)*.
*(Xóa mục `5.4 Kết luận` thừa).*

---

### Phần cuối báo cáo
- **Tài liệu tham khảo** *(chuẩn IEEE `[1], [2]...`, bổ sung tài liệu UML, JWT RFC 7519, Argon2 RFC 9106, REST, tài liệu môn học và **trích dẫn đầy đủ bằng `\cite{}` trong Chương 2–3**)*.
- **Phụ lục A.** Chi tiết lược đồ cơ sở dữ liệu (12 bảng, 9 Enum và chỉ mục PostgreSQL) *(giống Phụ lục A bài mẫu)*.
- **Phụ lục B.** Danh mục đầy đủ REST API Endpoints *(gộp 4 bảng API từ Chương 3 xuống đây, thống nhất cột `Method | Endpoint | Quyền | Chức năng`, giống Phụ lục B bài mẫu)*.
- **Phụ lục C.** Danh mục bộ kiểm thử tự động và quy trình CI *(bỏ ảnh test lặp lại Hình 4.6, bỏ phần hướng dẫn chạy local lặp lại 4.1)*.

---

## 3. Cấu trúc thư mục dự án Overleaf đề xuất

Hiện tại dự án Overleaf chỉ có **1 file `main.tex` dài 1.133 dòng** và chưa có thư mục ảnh nào. Nên tổ chức lại thành cấu trúc đa tệp như sau để 4 thành viên chỉnh sửa song song không bị xung đột và dễ quản lý ảnh:

```text
Recruiment_management-system/
├── main.tex                      # Tệp chính: preamble, trang bìa, cấu hình fancyhdr, \include các chương
├── references.bib                # Tài liệu tham khảo chuẩn BibTeX/IEEE (hoặc giữ thebibliography trong main.tex)
├── frontmatter/
│   ├── cover.tex                 # Trang bìa
│   ├── preface.tex               # Lời mở đầu
│   ├── abbreviations.tex         # Danh mục từ viết tắt
│   └── task_allocation.tex       # Bảng phân công công việc nhóm (đặt đầu báo cáo)
├── chapters/
│   ├── chap1_overview.tex        # Chương 1: Tổng quan đề tài
│   ├── chap2_theory.tex          # Chương 2: Cơ sở lý thuyết và công nghệ
│   ├── chap3_analysis_design.tex # Chương 3: Phân tích yêu cầu và thiết kế hệ thống
│   ├── chap4_impl_testing.tex    # Chương 4: Triển khai, kiểm thử và đánh giá
│   └── chap5_conclusion.tex      # Chương 5: Kết luận và hướng phát triển
├── appendices/
│   ├── appA_database.tex         # Phụ lục A: Chi tiết 12 bảng CSDL, 9 Enum & Index
│   ├── appB_api.tex              # Phụ lục B: Danh mục đầy đủ REST API
│   └── appC_tests_ci.tex         # Phụ lục C: Danh mục 25 BE + 13 FE test files & CI
└── images/
    ├── diagrams/                 # Sơ đồ thiết kế (Chương 3)
    │   ├── usecase_overview.png
    │   ├── architecture.png
    │   ├── erd_12tables.png
    │   ├── seq_auth.png
    │   ├── state_job.png
    │   ├── state_application.png
    │   ├── seq_interview_notification.png
    │   ├── seq_report_trust.png
    │   └── ui_sitemap.png
    ├── ui/                       # Ảnh chụp màn hình thực tế (Chương 4.2)
    │   ├── public_login.png
    │   ├── public_jobs_search.png
    │   ├── candidate_cvs.png
    │   ├── candidate_applications.png
    │   ├── candidate_report_modal.png
    │   ├── recruiter_jobs.png
    │   ├── recruiter_applicants.png
    │   ├── recruiter_interviews.png
    │   ├── admin_jobs.png
    │   ├── admin_reports.png
    │   ├── admin_companies_trust.png
    │   └── admin_audit_logs.png
    └── evidence/                 # Ảnh minh chứng môi trường, test, CI, phân quyền (Chương 4.1 & 4.3)
        ├── env_docker_swagger.png
        ├── test_jest_vitest.png
        ├── ci_github_actions.png
        └── rbac_api_evidence.png
```

**Lý do nên tách thư mục dự án Overleaf:**
- **Tránh xung đột khi 4 người cùng sửa:** Một file `main.tex` > 1.100 dòng rất khó đọc, khó rà soát và dễ ghi đè nhầm khi nhiều thành viên chỉnh cùng lúc.
- **Tách rạch ròi 3 loại ảnh (`diagrams/`, `ui/`, `evidence/`):** Nhìn vào thư mục là kiểm tra ngay được ảnh nào còn thiếu cho Chương 3 (sơ đồ) và Chương 4 (giao diện + kiểm thử).
- **Dễ bảo trì & biên dịch:** Dùng `\input{...}` hoặc `\include{...}` trong `main.tex` giữ nguyên đầu ra PDF nhưng gọn gàng, sạch sẽ.

---

## 4. Bảng tổng hợp các điểm sửa đổi và lý do chi tiết

### 4.1. Sửa đổi về cấu trúc & bố cục (đối chiếu báo cáo mẫu)

| Hạng mục | Hiện trạng (`Cấu trúc báo cáo.md` & `main.tex`) | Sửa đổi đề xuất | Lý do sửa đổi |
|---|---|---|---|
| **Phần đầu – Lời mở đầu** | Gộp chung Cam đoan + Lời cảm ơn + Tóm tắt + Từ khóa vào 1 mục. | Viết `Lời mở đầu` gọn ~1 trang (3 đoạn); tách trang riêng nếu cần Cam đoan/Cảm ơn. | Đúng chuẩn báo cáo mẫu (trang 2), tránh ôm đồm nhiều mục khác bản chất vào cùng một chương không đánh số. |
| **Bảng phân công công việc** | Vừa đặt ở đầu báo cáo (`L137`), vừa lặp nguyên bảng ở **Phụ lục A** (`L996`); file `.md` còn nhầm với bảng "phân công viết báo cáo". | Chỉ giữ **1 bảng duy nhất** ở đầu báo cáo (bổ sung cột MSSV), xóa Phụ lục A; tách kế hoạch viết báo cáo ra làm tài liệu nội bộ. | Giống báo cáo mẫu (trang 10–11): không lặp thông tin; báo cáo nộp chỉ ghi đóng góp thực tế xây dựng sản phẩm. |
| **Chương 1** | Chia vụn 6 mục (`1.1–1.6`); lặp từ "phạm vi" ở `1.3` & `1.4`; lặp mô tả 4 Actor với mục `3.2`. | Gộp gọn thành **3 mục** (`1.1`, `1.2`, `1.3`) kèm Bảng 1.1 tóm tắt quy mô & phạm vi. | Giống Chương 1 mẫu (chỉ 3 mục, chiếm ~10%), tránh lặp ý giữa Chương 1 và Chương 3. |
| **Chương 2** | Có 6 mục (`2.1–2.6`); mục `2.6` lặp lý do chọn Modular Monolith với mục `3.5`. | Giữ **5 mục** (`2.1–2.5`); đưa phần đánh đổi kiến trúc về duy nhất mục `3.3` (Kiến trúc tổng thể). | Giữ Chương 2 cô đọng (~12–15%), không lặp lập luận kiến trúc ở hai chương liên tiếp. |
| **Chương 3** | Có tới **11 mục** (`3.1–3.11`); mục `3.1` trùng Chương 1; 4 bảng API dài chiếm nhiều trang; mục `3.10` chèn ảnh UI thực tế; có mục `3.11` riêng. | Rút gọn còn **7 mục** (`3.1–3.7`): bỏ `3.1` và `3.11`, đẩy bảng API đầy đủ xuống **Phụ lục B**, chuyển toàn bộ ảnh UI thật sang `4.2`. | Giữ Chương 3 đúng chuẩn chương trọng tâm (giàu sơ đồ phân tích/thiết kế, không bị loãng bởi bảng liệt kê dài hay trùng lặp với Chương 1 & 4). |
| **Chương 4** | Có 5 mục (`4.1–4.5`); thiếu ảnh giao diện thật; `4.5 Tổng kết chương` thừa; `4.3.4` chỉ ghi "chưa đo hiệu năng". | Gọn thành **3 mục** (`4.1`, `4.2`, `4.3`): gom toàn bộ ảnh UI 4 vai trò vào `4.2`, bỏ `4.5`, bổ sung bằng chứng `EXPLAIN ANALYZE` hoặc đo phản hồi thực tế. | Đúng khung 3 mục rất hiệu quả của Chương 4 mẫu (Môi trường → Giao diện → Kiểm thử & đánh giá định lượng). |
| **Chương 5** | Có 4 mục (`5.1–5.4`), thừa mục `5.4 Kết luận`. | Chỉ giữ **3 mục** (`5.1 Kết quả`, `5.2 Hạn chế`, `5.3 Hướng phát triển` đối ứng 1–1 với `5.2`). | `5.4 Kết luận` lặp lại chính tên Chương 5 và lặp nội dung `5.1`; báo cáo mẫu chỉ có đúng 3 mục. |
| **Phụ lục** | 4 phụ lục trên Overleaf (A: phân công lặp, B: test + ảnh trùng Hình 4.3, C: cách chạy lặp `4.1`, D: ảnh UI lẽ ra ở `4.2`); 6 phụ lục A–F trong file `.md`. | Rút gọn còn **3 phụ lục tra cứu đúng nghĩa**: A (Chi tiết 12 bảng DB & 9 Enum), B (Danh mục REST API), C (Danh mục bộ test & CI). | Loại bỏ hoàn toàn nội dung trùng lặp với thân bài; học đúng cách bài mẫu dùng Phụ lục làm nơi tra cứu Schema & API. |
| **Đoạn mở/kết chương** | Chưa có đoạn dẫn nhập đầu chương và chuyển tiếp cuối chương (chỉ có 2 mục `3.11`, `4.5` tách riêng). | Thêm đoạn dẫn ngắn đầu Chương 1–5 và đoạn chốt ngắn cuối Chương 1–4 (không đánh số mục). | Tạo mạch logic liên kết chặt chẽ giữa các chương giống phong cách báo cáo mẫu. |

### 4.2. Sửa lỗi "lộ dấu vết ghép bài" & thiếu đồng nhất bảng biểu

| Vấn đề phát hiện trong `main.tex` | Sửa đổi đề xuất | Lý do sửa đổi |
|---|---|---|
| Tên thành viên `(Tiến)`, `(Nam)`, `(Oanh)`, `(Thành)` nằm trong tiêu đề 4 bảng FR, 4 bảng API và mục `4.2.1–4.2.2`. | Gỡ toàn bộ tên thành viên khỏi thân bài và tiêu đề bảng; chỉ giữ ở Trang bìa và Bảng phân công đầu báo cáo. | Báo cáo đồ án phải là một tài liệu kỹ thuật thống nhất, không lộ dấu hiệu cắt ghép 4 bài riêng lẻ. |
| Bảng `4.3.3` có thêm 2 dòng tách riêng `Backend unit test (phần Oanh)` và `Frontend test (phần Oanh)`. | Xóa 2 dòng tách riêng, chỉ báo cáo số liệu tổng hệ thống (25 suites / 281 BE tests; 13 files / 42 FE tests) hoặc phân bổ đều theo từng module kỹ thuật. | Tránh thiên lệch hình thức giữa các thành viên trong bảng kết quả chung. |
| Cột cuối bảng FR của Oanh là `Tiêu chí kiểm thử chính`, còn 3 bảng FR kia là `Trạng thái`. | Thống nhất tất cả bảng FR về cùng 1 cấu trúc cột (`Mã FR \| Mô tả \| Mã UC \| Actor / Module \| Trạng thái`). | Đảm bảo tính nhất quán chuyên nghiệp của bảng biểu toàn báo cáo. |
| Tên cột bảng API không thống nhất (`Đường dẫn / Quyền / Mục đích` vs. `Endpoint / Phân quyền / Mô tả chức năng`). | Gộp 4 bảng API xuống Phụ lục B với cùng một tiêu đề cột chuẩn (`Method \| Endpoint \| Phân quyền \| Chức năng chính`). | Giúp người đọc tra cứu dễ dàng, đồng bộ thuật ngữ. |
| Mã test case đặt theo tên người (`TC-T01`, `TC-N01`, `TC-O01`, `TC-H01`). | Đổi sang mã theo phân hệ chức năng (`TC-AUTH-01`, `TC-JOB-01`, `TC-APP-01`, `TC-REP-01`, `TC-INT-01`). | Chuẩn hóa theo quy ước kỹ thuật phần mềm. |

### 4.3. Sửa lỗi thiếu sơ đồ, sai vị trí hình & trùng lặp bằng chứng

| Vấn đề phát hiện trong `main.tex` | Sửa đổi đề xuất | Lý do sửa đổi |
|---|---|---|
| 13/13 hình đều là khung trống `\fbox`, chưa có ảnh nào upload lên Overleaf. | Vẽ và chụp đủ ảnh, upload vào `images/` và thay bằng `\includegraphics`. | Không thể nộp báo cáo còn khung trống. |
| Chương 2 nêu dùng Use Case, ERD, State, Sequence nhưng Chương 3 **chưa có** hình Use Case, ERD, State Diagram và 2 Sequence Diagram chính. | Bổ sung đầy đủ các sơ đồ UML thật vào `3.2`, `3.4`, `3.5`. | Đảm bảo nhất quán giữa tuyên bố ở Chương 2 và nội dung thực tế ở Chương 3; tăng chất lượng trực quan cho chương trọng tâm. |
| `Hình 3.3` (Minh chứng phân quyền API) đặt ở Chương 3; ảnh UI nằm rải ở `3.10` và Phụ lục D; Chương 4 không có ảnh UI. | Chuyển `Hình 3.3` sang `4.3.2` (Kiểm thử); gom toàn bộ ảnh UI 4 vai trò vào `4.2` (dạng subfigure `(a), (b), (c)`). | Phân tách rạch ròi: Chương 3 = Thiết kế (sơ đồ), Chương 4 = Sản phẩm thật & Kiểm chứng (ảnh UI + bằng chứng test). |
| `Hình 4.3` và `Hình B.1` cùng chèn một ảnh kết quả test (281 BE / 42 FE). | Chỉ giữ 1 hình duy nhất ở Chương 4 (`4.3.1`), xóa `Hình B.1`. | Loại bỏ trùng lặp hình vẽ. |

### 4.4. Sửa lỗi kỹ thuật, số liệu & trình bày LaTeX

| Vấn đề phát hiện trong `main.tex` | Sửa đổi đề xuất | Lý do sửa đổi |
|---|---|---|
| Trang bìa còn nguyên placeholder `[TÊN TRƯỜNG]`, `[MSSV]` của 3 thành viên. | Điền đầy đủ thông tin thật của trường, khoa, học phần, GVHD và đủ họ tên + MSSV 4 thành viên. | Bắt buộc hoàn thiện trước khi nộp. |
| Mục `3.6` ghi **"8 kiểu liệt kê"** nhưng liệt kê **9 Enum** (`Role`, `JobStatus`, `JobType`, `JobLevel`, `ApprovalSource`, `ReportReason`, `ReportStatus`, `ApplicationStatus`, `NotificationType`). | Sửa lại thành **9 kiểu liệt kê**. | Sửa lỗi đếm sai số liệu thực tế. |
| Mục `4.3.3` còn câu nhắc *"cần đính kèm log CI khi nộp"*. | Chạy CI hoặc cập nhật kết quả thật, xóa ghi chú nội bộ. | Không để lại câu nhắc nháp trong bản nộp chính thức. |
| Có 5 tài liệu tham khảo nhưng **0 lệnh `\cite{}`** trong toàn bài; mục `[5]` tự trích dẫn repo nhóm. | Bổ sung nguồn chuẩn học thuật/kỹ thuật (UML, JWT RFC 7519, Argon2 RFC 9106, REST...) và gắn `\cite{}` trong Chương 2–3. | Tuân thủ quy ước trích dẫn học thuật như báo cáo mẫu (12 tài liệu đều được trích dẫn trong bài). |
| `\listoffigures` và `\listoftables` thiếu `\addcontentsline{toc}{chapter}{...}`. | Thêm `\addcontentsline` cho cả hai danh mục ngay sau `\clearpage`. | Giúp Mục lục hiển thị đầy đủ Danh mục hình vẽ và Danh mục bảng biểu giống bài mẫu. |
| Nạp đồng thời `\usepackage[vietnamese]{babel}` và `\usepackage{vntex}`. | Bỏ `\usepackage{vntex}` (giữ `[T5]{fontenc}` + `[vietnamese]{babel}`). | Tránh cảnh báo hoặc xung đột gói tiếng Việt trên TeX Live hiện đại. |
| Chưa có header/footer trang (`fancyhdr`) và đánh số hình cứng bên trong khung `\fbox`. | Bổ sung `fancyhdr` (tên chương + tên đề tài/nhóm) và tham chiếu hình hoàn toàn qua `\ref{fig:...}`. | Nâng tính thẩm mỹ, chuyên nghiệp ngang tầm báo cáo mẫu và tránh lệch số hình tự động. |

---

## 5. Checklist hoàn thiện nhanh cho nhóm

- [ ] **Thông tin chung:** Chốt đầy đủ họ tên + MSSV 4 thành viên, tên học phần, mã lớp, GVHD để điền Trang bìa và Bảng phân công đầu báo cáo.
- [ ] **Tái cấu trúc Overleaf:** Tách `main.tex` sang cấu trúc thư mục mục 3, cập nhật mục lục theo mục 2, gỡ toàn bộ tên thành viên khỏi tiêu đề bảng/thân bài và sửa lỗi `8` → `9` Enum.
- [ ] **Bộ sơ đồ thiết kế (Chương 3):** Vẽ & xuất ảnh rõ nét cho Use Case tổng thể, Kiến trúc tổng thể, ERD 12 bảng, State Diagram (`JobStatus`, `ApplicationStatus`), Sequence Diagram (Auth, Phỏng vấn & Thông báo, Báo cáo & Công ty tin cậy), và Sơ đồ điều hướng UI.
- [ ] **Bộ ảnh giao diện & bằng chứng (Chương 4):** Chụp ảnh UI thực tế cả 4 vai trò (dùng dữ liệu mẫu, che thông tin nhạy cảm), ảnh Docker/Swagger, ảnh kết quả test `281/281` BE + `42/42` FE, ảnh GitHub Actions CI, ảnh kiểm thử RBAC và log `EXPLAIN ANALYZE` PostgreSQL (nếu bổ sung đánh giá hiệu năng).
- [ ] **Rà soát cuối:** Kiểm tra tất cả `\ref{}` và `\cite{}` không hiện `[?]` / `??`, kiểm tra Mục lục/Danh mục hình/bảng khớp trang, không còn khung `\fbox` hay ghi chú nội bộ.

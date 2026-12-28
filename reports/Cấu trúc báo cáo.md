# Cấu trúc báo cáo đồ án

## Đề tài

**Hệ thống quản lý tuyển dụng – Recruitment Management System**

> Dàn ý được xây dựng theo sản phẩm thực tế là một ứng dụng web React + Vite, NestJS, PostgreSQL và Prisma. Theo lưu ý của giảng viên, trọng tâm báo cáo là **phân tích yêu cầu và thiết kế hệ thống**; phần này nên chiếm khoảng 40–45% nội dung chính. Các mục về kết quả cần điền bằng bằng chứng nhóm tự kiểm tra, không suy diễn số liệu.

## Quy ước khi viết

- Mô tả riêng **phạm vi đã triển khai** và **hướng phát triển/chưa triển khai**. Theo tài liệu dự án, đặt lại mật khẩu, xác thực email, yêu thích việc làm và tải logo trực tiếp chưa hoàn tất; logo công ty hiện dùng URL.
- Dùng thống nhất tên actor, use case, mã FR/BR, trạng thái và thuật ngữ theo tài liệu đặc tả.
- Các hình, bảng, ảnh giao diện, số liệu kiểm thử và kết luận phải có nguồn hoặc bằng chứng tương ứng. Kiểm tra lại test/build trước khi ghi kết quả cuối.
- Tránh chép dài phần lý thuyết công nghệ; chỉ trình bày khái niệm cần thiết để giải thích lựa chọn thiết kế của hệ thống.

## Phần đầu báo cáo

1. **Trang bìa**
   - Tên trường/khoa, học phần, tên đề tài.
   - Giảng viên hướng dẫn; danh sách thành viên, mã sinh viên.
   - Địa điểm và thời gian hoàn thành.
2. **Lời mở đầu** — gộp thành một phần thống nhất:
   - Cam đoan về tính trung thực, nguồn tham khảo và phần việc của nhóm (nếu học phần yêu cầu).
   - Lời cảm ơn giảng viên và những người hỗ trợ (nếu sử dụng).
   - Tóm tắt bối cảnh, mục tiêu, phạm vi, cách tiếp cận, chức năng chính và kết quả đã kiểm chứng.
   - Từ khóa: tuyển dụng, ứng viên, tin tuyển dụng, NestJS, React, PostgreSQL.
3. **Mục lục**.
4. **Danh mục hình, bảng, từ viết tắt**.
5. **Bảng phân công công việc nhóm** (bản tổng hợp ở cuối tài liệu này).

# Chương 1. Tổng quan đề tài

## 1.1 Bối cảnh và lý do chọn đề tài

- Quy trình tuyển dụng qua website và khó khăn khi quản lý riêng lẻ tin tuyển dụng, hồ sơ, trạng thái ứng tuyển, lịch phỏng vấn.
- Nhu cầu kết nối ba nhóm chính: ứng viên, nhà tuyển dụng và quản trị viên.
- Động cơ xây dựng một hệ thống quản lý xuyên suốt quy trình tuyển dụng.

## 1.2 Bài toán và mục tiêu

- Mô tả bài toán nghiệp vụ mà hệ thống giải quyết.
- Mục tiêu chức năng: tìm việc, đăng tuyển, tiếp nhận và xử lý hồ sơ, quản lý phỏng vấn, quản trị nền tảng.
- Mục tiêu chất lượng: phân quyền, toàn vẹn dữ liệu, bảo vệ CV, khả năng bảo trì và trải nghiệm sử dụng.

## 1.3 Đối tượng sử dụng và phạm vi

- **Guest:** tìm kiếm/xem việc làm, đăng ký và đăng nhập.
- **Candidate:** quản lý hồ sơ và CV, ứng tuyển, theo dõi đơn; báo cáo tin vi phạm.
- **Recruiter:** quản lý công ty và tin, xử lý hồ sơ, lập lịch phỏng vấn.
- **Admin:** quản lý tài khoản, duyệt/gỡ tin, xử lý báo cáo và xem chức năng quản trị.
- Xác định chức năng nằm trong sản phẩm hiện tại, chức năng mở rộng đã có và chức năng chưa triển khai.

## 1.4 Phương pháp và phạm vi thực hiện

- Thu thập/đặc tả yêu cầu từ tài liệu nghiệp vụ; phân tích actor, use case và business rules.
- Thiết kế ứng dụng web client–server, cơ sở dữ liệu quan hệ và API REST.
- Hiện thực, kiểm thử và đánh giá trên môi trường nhóm sử dụng.
- Nêu rõ giả định và giới hạn; không tuyên bố khảo sát người dùng hay triển khai production nếu nhóm không có bằng chứng.

## 1.5 Sản phẩm và đóng góp

- Ứng dụng web quản lý quy trình tuyển dụng.
- Các cơ chế nghiệp vụ quan trọng: phân quyền, quy trình duyệt tin, trạng thái đơn, lịch phỏng vấn, công ty tin cậy và báo cáo vi phạm.
- Những kết quả kiểm thử thực tế, sẽ được trình bày ở Chương 4.

## 1.6 Bố cục báo cáo

- Tóm tắt nội dung và mục đích của từng chương.

# Chương 2. Cơ sở lý thuyết và công nghệ

> Chỉ chọn kiến thức có liên hệ trực tiếp với thiết kế; ưu tiên giải thích vì sao công nghệ phù hợp với quy mô và yêu cầu của dự án.

## 2.1 Cơ sở phân tích và thiết kế hệ thống

- Actor, use case, yêu cầu chức năng và phi chức năng.
- UML sử dụng trong báo cáo: use case, activity, sequence, state diagram và ERD.

## 2.2 Kiến trúc ứng dụng web và REST API

- Mô hình frontend–backend–database; giao tiếp HTTP/JSON.
- Trách nhiệm của React frontend và NestJS backend; nguyên tắc controller/service/module.
- Validation, mã trạng thái HTTP và xử lý lỗi API.

## 2.3 Xác thực và phân quyền

- JWT access/refresh token, cookie `httpOnly` và lưu refresh token dạng hash.
- RBAC, guard và nguyên tắc kiểm tra quyền ở backend.

## 2.4 Cơ sở dữ liệu quan hệ và giao dịch

- PostgreSQL, khóa chính/ngoại, quan hệ, unique constraint, index và chuẩn hóa dữ liệu.
- Prisma ORM, schema, migration và transaction.
- Lý do cần ràng buộc ở cơ sở dữ liệu bên cạnh kiểm tra nghiệp vụ trong service.

## 2.5 Công nghệ giao diện, tệp và thông báo

- React, Vite, React Router, TanStack Query, React Hook Form/Zod và Tailwind CSS theo phần thực sự được dùng.
- Lưu trữ CV qua `StorageService`; SMTP/Nodemailer và thông báo trong ứng dụng.
- Docker Compose và quy trình kiểm thử phù hợp với môi trường dự án.

## 2.6 Lựa chọn công nghệ và đánh đổi

- Tóm tắt lựa chọn stack TypeScript thống nhất, PostgreSQL và kiến trúc module.
- Giải thích ngắn các công nghệ không chọn (microservices, Redis, message queue, GraphQL, Kubernetes) theo quy mô và nhu cầu hiện tại.

# Chương 3. Phân tích yêu cầu và thiết kế hệ thống

> **Chương trọng tâm của báo cáo.** Nên dành nhiều hình/bảng để thể hiện mô hình nghiệp vụ, kiến trúc, dữ liệu, luồng trạng thái và thiết kế giao diện. Nêu rõ phần nào là đặc tả và phần nào đã được hiện thực.

## 3.1 Hiện trạng, vấn đề và phạm vi hệ thống

- Quy trình tuyển dụng mục tiêu và các vấn đề cần giải quyết.
- Ranh giới hệ thống, hệ thống ngoài có tương tác (ví dụ SMTP) và các giả định.

## 3.2 Actor và phân quyền

- Định nghĩa Guest, Candidate, Recruiter, Admin.
- Bảng quyền theo actor: xem/tìm việc, quản lý tin, quản lý hồ sơ, duyệt tin, quản lý báo cáo.
- Xác định hành động được phép/không được phép và nơi thực thi kiểm tra quyền.

## 3.3 Đặc tả yêu cầu

### 3.3.1 Yêu cầu chức năng

- Auth và tài khoản.
- Tìm kiếm việc làm, trang công ty và tin tuyển dụng.
- Hồ sơ Candidate, CV, ứng tuyển và lịch sử ứng tuyển.
- Recruiter xử lý ứng viên, trạng thái đơn, lịch phỏng vấn và thông báo.
- Admin quản lý người dùng, duyệt tin, dashboard và audit log.
- Công ty tin cậy, báo cáo tin vi phạm và xử lý báo cáo.
- Lập bảng liên kết **FR – UC – actor – module – tiêu chí kiểm thử**; dùng mã trong `Usecase & FR.md`.

### 3.3.2 Yêu cầu phi chức năng

- Bảo mật và quyền riêng tư (mật khẩu/token, CV, phân quyền, dữ liệu cá nhân).
- Tính toàn vẹn, nhất quán và khả năng truy vết.
- Hiệu năng tìm kiếm/phân trang theo mục tiêu đã đặc tả và đo được.
- Khả năng bảo trì, mở rộng, tính dễ sử dụng và khả năng triển khai.
- Ghi tiêu chí định lượng chỉ khi nhóm xác nhận chúng và có kết quả đo.

### 3.3.3 Quy tắc nghiệp vụ

- BR-01 đến BR-08: email duy nhất, đơn ứng tuyển duy nhất, điều kiện ứng tuyển, công ty trước khi đăng tin, không xóa tin đã có hồ sơ, vô hiệu token khi khóa, điều kiện tạo phỏng vấn và duyệt lại khi sửa tin.
- BR-09 đến BR-11: tự duyệt cho công ty tin cậy, tự ẩn khi đủ báo cáo khác nhau, điều kiện cấp tin cậy.
- Nêu nơi thực thi và cách kiểm chứng mỗi quy tắc.

## 3.4 Mô hình Use Case

- Sơ đồ Use Case tổng thể theo bốn vai trò.
- Danh mục UC và đối chiếu với phạm vi triển khai hiện tại.
- Đặc tả luồng chính, luồng thay thế, tiền/hậu điều kiện cho các ca tiêu biểu:
  1. Đăng ký/đăng nhập và làm mới phiên.
  2. Tìm kiếm việc làm và xem chi tiết.
  3. Recruiter tạo/gửi duyệt tin.
  4. Candidate ứng tuyển và theo dõi trạng thái.
  5. Recruiter xử lý hồ sơ và lên lịch phỏng vấn.
  6. Admin duyệt tin, cấp/thu hồi tin cậy và xử lý báo cáo.

## 3.5 Thiết kế kiến trúc tổng thể

- Sơ đồ triển khai logic: React SPA → NestJS REST API → PostgreSQL; các tích hợp SMTP và lưu tệp.
- Luồng request/response, xác thực, phân quyền, validation và truy cập dữ liệu.
- Phân rã module backend, feature/page frontend và trách nhiệm mỗi lớp.
- Nêu lý do chọn modular monolith thay vì microservices ở quy mô dự án.

## 3.6 Thiết kế cơ sở dữ liệu

- ERD tổng thể và giải thích quan hệ, lực lượng (cardinality).
- Các thực thể chính: `users`, `companies`, `jobs`, `job_reports`, `refresh_tokens`, `notifications`, `candidate_profiles`, `cvs`, `applications`, `application_status_histories`, `interviews`, `audit_logs`.
- Mô tả thuộc tính, khóa, quan hệ, enum, unique/index và soft delete của các bảng quan trọng.
- Giải thích các ràng buộc đáng chú ý: email duy nhất, `(candidateId, jobId)`, `(jobId, reporterId)`, không xóa tin đã có đơn.
- Mô tả migration/backfill nếu có; đối chiếu ERD với schema hiện tại.

## 3.7 Thiết kế quy trình và trạng thái

- Activity/sequence đăng ký, đăng nhập, refresh và khóa tài khoản.
- Vòng đời tin tuyển dụng: DRAFT, PENDING, APPROVED, CLOSED, REJECTED.
- Vòng đời đơn ứng tuyển và kiểm soát chuyển trạng thái; phân biệt hành động Candidate với Recruiter.
- Luồng tạo/hủy lịch phỏng vấn và phát thông báo trong transaction.
- Luồng BR-09/10/11: tự duyệt, báo cáo đạt ngưỡng, Admin TAKEDOWN/DISMISS và đánh giá tin cậy.
- Với từng sơ đồ, mô tả điểm quyết định, dữ liệu đọc/ghi và kết quả lỗi.

## 3.8 Thiết kế API và hợp đồng dữ liệu

- Bảng endpoint theo module: method, path, quyền, request/response chính.
- Quy ước DTO, validation, phân trang, mã lỗi và bảo vệ endpoint.
- Đưa ví dụ request/response đã lược bỏ dữ liệu nhạy cảm; tham chiếu Swagger khi phù hợp.

## 3.9 Thiết kế bảo mật và xử lý dữ liệu

- JWT/cookie, refresh token rotation/revocation và RBAC.
- Quyền truy cập CV; giới hạn loại/kích thước và lưu trữ ngoài public.
- Kiểm tra quyền sở hữu công ty/tin/đơn; giới hạn báo cáo và bảo vệ thông tin người báo cáo.
- Audit log, email, thông báo và xử lý lỗi; nêu các giới hạn bảo mật còn tồn tại nếu có.

## 3.10 Thiết kế giao diện và điều hướng

- Sơ đồ điều hướng theo vai trò.
- Wireframe/ảnh màn hình chính: trang tìm việc/chi tiết, Candidate, Recruiter, Admin.
- Mô tả trạng thái loading, empty, validation và lỗi cho các luồng quan trọng.
- Chú thích ảnh và liên kết từng màn hình với use case tương ứng.

## 3.11 Tổng kết thiết kế

- Bảng truy vết **yêu cầu → use case → module/API → bảng dữ liệu → test**.
- Các quyết định thiết kế quan trọng và lý do.

# Chương 4. Hiện thực, kiểm thử và đánh giá

## 4.1 Môi trường và cách triển khai

- Phiên bản runtime/thư viện, cấu hình máy, PostgreSQL và Docker thực tế đã dùng.
- Cách cấu hình môi trường, migrate/generate Prisma và chạy frontend/backend.
- Phân biệt môi trường phát triển với production; không gọi cấu hình dev là production.

## 4.2 Hiện thực hệ thống

- Cấu trúc mã nguồn và cách phân chia module.
- Hiện thực backend: controllers, DTO, services, guards, Prisma, email/storage.
- Hiện thực frontend: routes, API client, pages/features, form và state.
- Trình bày một số luồng tiêu biểu từ giao diện tới API và database.
- Chèn ảnh giao diện đã chạy thực tế; không dùng ảnh minh họa thay cho sản phẩm.

## 4.3 Kế hoạch và kết quả kiểm thử

- Chiến lược unit, integration, e2e và kiểm thử thủ công.
- Bảng test case theo yêu cầu/BR, dữ liệu vào, bước kiểm thử, kết quả mong đợi, kết quả thực tế.
- Ưu tiên các ca phân quyền, trạng thái tin/đơn, ứng tuyển trùng, CV, lịch phỏng vấn, báo cáo ngưỡng và giao dịch đồng thời.
- Báo cáo kết quả lint, build, test; ghi môi trường, lệnh chạy và thời điểm.
- Nếu đo hiệu năng, ghi phương pháp, dữ liệu, số lần chạy và kết quả; tránh đưa số liệu dự kiến như kết quả.

## 4.4 Đánh giá theo yêu cầu

- Ma trận FR/UC: hoàn thành, một phần, chưa triển khai.
- Đối chiếu tiêu chí phi chức năng và mục tiêu ban đầu dựa trên bằng chứng.
- Phân tích lỗi/giới hạn phát hiện trong kiểm thử và biện pháp xử lý.

## 4.5 Tổng kết chương

# Chương 5. Kết luận và hướng phát triển

## 5.1 Kết quả đạt được

- Tóm tắt chức năng, thiết kế và kiểm thử đã xác nhận.

## 5.2 Hạn chế

- Nêu đúng các tính năng chưa có; các giới hạn triển khai, vận hành và kiểm thử.
- Tách hạn chế hiện hữu khỏi ý tưởng chưa thực hiện.

## 5.3 Hướng phát triển

- Xác thực email/đặt lại mật khẩu, yêu thích việc làm, tải logo trực tiếp nếu còn trong phạm vi sản phẩm.
- Nâng cấp triển khai production, CI/e2e và quan sát hệ thống nếu phù hợp.
- Xếp ưu tiên theo giá trị, rủi ro và nguồn lực.

## 5.4 Kết luận

## Tài liệu tham khảo

- Tài liệu chính thức của framework/công nghệ, tài liệu môn học và nguồn dùng trong phân tích.
- Trích dẫn thống nhất trong nội dung; không liệt kê nguồn không sử dụng.

## Phụ lục đề xuất

- **A.** Đặc tả Use Case và danh mục FR/BR đầy đủ.
- **B.** ERD/lược đồ dữ liệu và bảng enum, index.
- **C.** Danh mục API/DTO và một số payload minh họa.
- **D.** Bộ test case chi tiết và kết quả chạy.
- **E.** Hướng dẫn cài đặt, cấu hình và chạy demo (loại bỏ secret).
- **F.** Ảnh giao diện bổ sung và bảng phân công chi tiết.

# Phân công nội dung báo cáo

Mỗi thành viên chịu trách nhiệm viết phần phân tích, thiết kế, hiện thực và kiểm thử của module mình phụ trách; dùng cùng thuật ngữ và mã UC/FR/BR. Các sơ đồ toàn hệ thống được một người tổng hợp, các chủ module rà soát tính chính xác.

| Thành viên | Phần nội dung chịu trách nhiệm chính | Nội dung và bằng chứng cần chuẩn bị |
|---|---|---|
| **Tiến** | Chương 1; Chương 2; các mục 3.2, 3.5, 3.9; Chương 4.1 và phần tích hợp | Bối cảnh, mục tiêu, phạm vi; cơ sở công nghệ chung; actor/RBAC; kiến trúc web tổng thể, auth và audit log; bảo mật token/CV ở mức nền tảng; Docker, cấu hình và CI đúng hiện trạng. Tổng hợp định dạng, kiểm tra truy vết và biên tập bản cuối cùng. |
| **Nam** | Các mục 3.3.1 (Company/Jobs/Search/Admin), 3.4 (UC tương ứng), 3.6 (Company/Job), 3.7 (Job/trust), 3.8 phần API Company/Jobs/Admin; Chương 4 phần module tương ứng | Đặc tả tin/công ty/tìm kiếm/quản trị; trạng thái và quy tắc duyệt tin; thiết kế công ty tin cậy, tự động duyệt, xử lý Admin và API; ảnh màn hình recruiter/admin; test case BR-04/05/08/09/11 và kết quả đã chạy. |
| **Oanh** | Các mục 3.3.1 (Candidate/CV/Application/Report), 3.4 (UC tương ứng), 3.6 (Candidate/Application/JobReport), 3.7 (Application/report), 3.8 API liên quan; Chương 4 phần module tương ứng | Hồ sơ Candidate, lưu CV, ứng tuyển/lịch sử; state machine và quy tắc chuyển trạng thái; báo cáo tin vi phạm BR-10 và luồng xử lý báo cáo phối hợp với Nam; ERD/constraint liên quan; ảnh màn hình; test case BR-02/03/10 và kết quả. |
| **Thành** | Các mục 3.3.1 (Interview/Notification/Dashboard), 3.4 (UC tương ứng), 3.7 (Interview/notification), 3.8 API liên quan; Chương 4 phần module tương ứng | Thiết kế lịch phỏng vấn, gửi email và thông báo in-app, dashboard; sequence diagram tạo/đổi/hủy lịch và phát thông báo; dữ liệu và tích hợp SMTP; ảnh màn hình; test case BR-07/notification/dashboard và kết quả. |
| **Cả nhóm** | Rà soát Chương 3–5, bảng phân công, phụ lục | Cùng đối chiếu chức năng với code và đặc tả; thống nhất ERD, sơ đồ hệ thống, ma trận truy vết; chạy lại kiểm thử phần liên quan; cung cấp ảnh/chứng cứ; rà chéo nội dung của thành viên khác. |

## Đầu mối và phụ thuộc khi ghép bài

- **Tiến** giữ bản tổng hợp, thống nhất mẫu hình/bảng, trích dẫn, thuật ngữ và mục lục; không thay thế trách nhiệm xác nhận kỹ thuật của chủ module.
- **Nam và Oanh** cùng rà soát luồng tin bị báo cáo: Nam xác nhận trạng thái tin/công ty và hành động Admin; Oanh xác nhận tiếp nhận báo cáo, dữ liệu và kiểm soát Candidate.
- Các mục kiến trúc, ERD, API tổng thể và ma trận truy vết cần được các chủ module xác nhận trước khi chốt.
- Nội dung Chương 4 chỉ được ghi là “đạt” khi có log/kết quả chạy tương ứng; các phát hiện trong tài liệu review cũ không tự động được coi là kết quả kiểm thử hiện tại.

## Tài liệu dự án dùng để đối chiếu

- [README.md](../README.md)
- [Usecase & FR.md](../docs/Usecase%20%26%20FR.md)
- [Phân chia công việc.md](../docs/Ph%C3%A2n%20chia%20c%C3%B4ng%20vi%E1%BB%87c.md)
- [Tech Stack.md](../docs/Tech%20Stack.md)
- [Bieu-do-va-API-tin-cay-bao-cao.md](../docs/Bieu-do-va-API-tin-cay-bao-cao.md)
- [NOTIFICATIONS.md](../docs/NOTIFICATIONS.md)
- [review_4.md](../docs/review_4.md) — ảnh chụp rà soát gần nhất về phạm vi triển khai và kiểm thử; cần chạy lại kiểm tra trước khi trích kết quả vào báo cáo.

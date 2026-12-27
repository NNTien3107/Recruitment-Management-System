# Báo cáo rà soát dự án Recruitment Management System

**Phạm vi:** rà soát tĩnh backend NestJS/TypeScript, frontend React/TypeScript, Prisma schema và migrations, Docker, tài liệu `docs/` và cấu hình CI. Không chỉnh sửa code, migration hoặc cấu hình. `git status` trước khi tạo báo cáo có các thay đổi chưa commit ở `backend/src/app.module.ts`, `backend/src/audit/**`, `backend/src/auth/auth.service.ts` và `frontend/src/app/router.tsx`, `frontend/src/layouts/nav-items.ts`; nội dung review tôn trọng và không sửa các file này.

**Giới hạn:** không chạy build, lint hoặc test để giữ rà soát ở chế độ chỉ đọc và tránh sinh artifact. Các mục dưới đây là lỗi/rủi ro phát hiện từ đọc mã; kết quả CI/runtime chưa được xác nhận trong lượt này. Các đánh giá mức độ dựa trên tác động nếu triển khai theo cấu hình hiện tại.

## Nghiêm trọng

### C1. Không có bước xác minh Recruiter trước khi cấp quyền tạo công ty và tin tuyển dụng

- **Vị trí:** [backend/src/auth/dto/register.dto.ts](backend/src/auth/dto/register.dto.ts:8), [backend/src/auth/auth.service.ts](backend/src/auth/auth.service.ts:17), [backend/src/companies/companies.controller.ts](backend/src/companies/companies.controller.ts:17), [backend/src/jobs/jobs.controller.ts](backend/src/jobs/jobs.controller.ts:25).
- **Nguyên nhân:** endpoint đăng ký công khai chấp nhận `role: RECRUITER`; ngay sau đăng ký có thể tạo công ty và đăng tin ở trạng thái `PENDING`. Không thấy quy trình xác minh email/doanh nghiệp hoặc phê duyệt tài khoản Recruiter; tài liệu `docs/Usecase & FR.md` đánh dấu xác thực email là chức năng tùy chọn, trong khi quyền Recruiter mở các nghiệp vụ thật.
- **Ảnh hưởng:** người đăng ký bất kỳ có thể tạo danh tính nhà tuyển dụng, nội dung chờ duyệt và sử dụng các endpoint recruiter sau khi tự tạo công ty. Admin duyệt tin không thay thế việc xác minh chủ thể đăng tin.
- **Đề xuất:** yêu cầu xác minh/duyệt Recruiter trước khi cấp quyền; giới hạn đăng ký công khai ở Candidate hoặc dùng trạng thái tài khoản chờ duyệt và kiểm tra trạng thái đó trong guard. Nếu MVP chấp nhận Recruiter tự đăng ký, ghi nhận đây là quyết định nghiệp vụ và bổ sung kiểm soát chống lạm dụng.

### C2. Khóa tài khoản và thu hồi refresh token không nguyên tử

- **Vị trí:** [backend/src/admin/admin.service.ts](backend/src/admin/admin.service.ts:95), [backend/src/admin/admin.service.ts](backend/src/admin/admin.service.ts:106), [backend/src/auth/auth.service.ts](backend/src/auth/auth.service.ts:76), [backend/src/auth/refresh-tokens.service.ts](backend/src/auth/refresh-tokens.service.ts:44).
- **Nguyên nhân:** Admin cập nhật `isLocked` trước rồi mới gọi thu hồi token trong một thao tác DB riêng. Refresh có thể đọc trạng thái chưa khóa, thắng thao tác `revokeIfActive`, sau đó phát hành refresh token mới trong lúc admin vừa khóa và đã hoàn tất lần thu hồi trước đó.
- **Ảnh hưởng:** có khe đua hiếm khiến token mới còn hiệu lực sau khi tài khoản bị khóa; token mới vẫn bị chặn khi dùng access token vì guard đọc DB, nhưng sau khi mở khóa refresh token đó có thể hoạt động lại.
- **Đề xuất:** thực hiện khóa và thu hồi token trong transaction, đồng thời ràng buộc phát hành refresh với trạng thái tài khoản hiện tại trong cùng transaction/điều kiện cập nhật để không thể phát hành sau khi khóa.

## Trung bình

### M1. Các API tạo/cập nhật công ty trả email chủ sở hữu

- **Vị trí:** [backend/src/companies/companies.service.ts](backend/src/companies/companies.service.ts:41), [backend/src/companies/companies.service.ts](backend/src/companies/companies.service.ts:54), [backend/src/companies/companies.service.ts](backend/src/companies/companies.service.ts:146).
- **Nguyên nhân:** kết quả `create` include `owner.email`; `update` gọi `findOne`, vốn trả toàn bộ quan hệ công khai gồm `jobs` và trả `company` nguyên trạng. Trong khi đó endpoint chi tiết công khai không chọn/include owner. Vì vậy người gọi endpoint có quyền tạo/cập nhật (Recruiter hoặc Admin) nhận email account của chủ công ty trong payload.
- **Ảnh hưởng:** lộ email cá nhân/doanh nghiệp qua response quản trị hoặc Recruiter; mở rộng dữ liệu cá nhân không cần thiết và payload update không đồng nhất.
- **Đề xuất:** dùng projection allow-list thống nhất cho create/update; không trả `owner.email` nếu use case không yêu cầu, hoặc chỉ trả trường liên hệ doanh nghiệp được công bố rõ.

### M2. Ứng tuyển có thể vượt qua điều kiện trạng thái do kiểm tra và ghi không nằm cùng transaction

- **Vị trí:** [backend/src/applications/applications.service.ts](backend/src/applications/applications.service.ts:50), [backend/src/applications/applications.service.ts](backend/src/applications/applications.service.ts:57), [backend/src/applications/applications.service.ts](backend/src/applications/applications.service.ts:73), [backend/src/applications/applications.service.ts](backend/src/applications/applications.service.ts:89).
- **Nguyên nhân:** CV, trạng thái/hạn tin và đơn trùng được đọc trước transaction tạo Application. Recruiter/Admin có thể đóng, xóa mềm, hoặc tin hết hạn giữa các bước đọc và ghi. Unique `(candidateId, jobId)` bảo vệ đơn trùng, nhưng không bảo vệ điều kiện tin còn nhận đơn.
- **Ảnh hưởng:** có thể lưu đơn cho tin vừa đóng/xóa mềm/hết hạn, trái BR-03. Tranh chấp đơn trùng có thể trả lỗi unique DB thay vì phản hồi Conflict thống nhất (filter chung có xử lý P2002, nhưng không phân biệt nguyên nhân).
- **Đề xuất:** đưa đọc/kiểm tra và tạo đơn vào transaction với isolation/điều kiện cập nhật phù hợp; bắt xung đột để trả lỗi nghiệp vụ có chủ đích. Duy trì unique constraint hiện tại.

### M3. Chặn xóa CV khi đang được dùng có khe đua và chưa bảo đảm đầy đủ qua khóa ngoại

- **Vị trí:** [backend/src/cvs/cvs.service.ts](backend/src/cvs/cvs.service.ts:233), [backend/src/cvs/cvs.service.ts](backend/src/cvs/cvs.service.ts:252), [backend/src/cvs/cvs.service.ts](backend/src/cvs/cvs.service.ts:260), [backend/prisma/schema.prisma](backend/prisma/schema.prisma:128), [backend/prisma/migrations/20261208120000_restrict_application_job_delete/migration.sql](backend/prisma/migrations/20261208120000_restrict_application_job_delete/migration.sql:1).
- **Nguyên nhân:** số đơn tham chiếu CV được đếm trước transaction xóa CV; có thể một đơn mới tham chiếu CV sau lần đếm. Schema khai báo `Cv.applications` nhưng không thể hiện `onDelete: Restrict` rõ như quan hệ Job; migration ban đầu tạo FK CV với `ON DELETE RESTRICT` (cần xác nhận migration hiện áp dụng đúng), nên DB có thể từ chối xóa hoặc tạo khe đua phụ thuộc FK thực tế.
- **Ảnh hưởng:** lỗi xóa không ổn định khi request đồng thời; trong môi trường thiếu/khác FK, đơn có thể mất CV gốc hoặc bị xóa lỗi muộn với 500. Cần đối chiếu trạng thái DB thật nếu migration từng được sửa thủ công.
- **Đề xuất:** chuyển kiểm tra tham chiếu và xóa DB vào cùng transaction, coi FK restrictive là lớp bảo vệ chuẩn, bắt lỗi ràng buộc thành Conflict/Bad Request. Xác nhận migration deployed và schema khớp nhau.

### M4. Docker Compose dùng thông tin xác thực mặc định và chạy backend/frontend ở chế độ development

- **Vị trí:** [docker-compose.yml](docker-compose.yml:1), [docker-compose.yml](docker-compose.yml:5), [docker-compose.yml](docker-compose.yml:20), [docker-compose.yml](docker-compose.yml:21), [backend/Dockerfile](backend/Dockerfile:15), [frontend/Dockerfile](frontend/Dockerfile:12).
- **Nguyên nhân:** PostgreSQL và JWT có default tĩnh, cổng DB/backend/frontend bind mọi interface; backend đặt `NODE_ENV: development`, chạy `start:dev`, Swagger mở và có bind mounts source. Cả hai Dockerfile là cấu hình dev, không phải image production hardening.
- **Ảnh hưởng:** triển khai Compose ngoài máy cá nhân mà không override env có thể để lộ DB/API với thông tin mặc định; hot reload và mount source tăng bề mặt triển khai, Swagger công khai làm lộ mô tả API.
- **Đề xuất:** tách compose dev và production; production bắt buộc secret mạnh qua secret manager/biến bắt buộc không có fallback, không public port DB nếu không cần, chạy build production và giới hạn Swagger theo môi trường/quyền truy cập.

### M5. Ràng buộc lương âm/thứ tự min-max chỉ có ở DTO/service, không có ở schema DB

- **Vị trí:** [backend/src/jobs/dto/create-job.dto.ts](backend/src/jobs/dto/create-job.dto.ts:80), [backend/src/jobs/jobs.service.ts](backend/src/jobs/jobs.service.ts:40), [backend/prisma/schema.prisma](backend/prisma/schema.prisma:64), các migration tạo bảng `jobs`.
- **Nguyên nhân:** kiểm tra `salaryMin <= salaryMax` và không âm dựa vào luồng DTO; database không có CHECK constraint. Script import hoặc thao tác DB khác có thể tạo dữ liệu sai. DTO update dùng PartialType nên service cần tiếp tục kiểm tra cặp giá trị (hiện có).
- **Ảnh hưởng:** dữ liệu lương lỗi làm sai lọc/sắp xếp và hiển thị cho ứng viên nếu ghi qua đường không đi qua API hiện tại.
- **Đề xuất:** bổ sung constraint DB trong migration mới và giữ validation API; xác định quy tắc với trường hợp chỉ một đầu lương có giá trị.

### M6. `findByOwnerId` trả tin đã duyệt nhưng hết hạn

- **Vị trí:** [backend/src/companies/companies.service.ts](backend/src/companies/companies.service.ts:128), [backend/src/companies/companies.service.ts](backend/src/companies/companies.service.ts:132), đối chiếu [backend/src/jobs/jobs.service.ts](backend/src/jobs/jobs.service.ts:102) và tài liệu `docs/Usecase & FR.md` FR-20.
- **Nguyên nhân:** trang công ty giới hạn `deletedAt: null` nhưng không lọc `deadline`; trang chi tiết công ty có lọc hạn và danh sách việc công khai cũng lọc theo ngày Việt Nam.
- **Ảnh hưởng:** trang recruiter/my-company có thể hiển thị tin hết hạn như tin còn hoạt động, không nhất quán với trang tìm việc và chi tiết công ty.
- **Đề xuất:** thống nhất định nghĩa “tin đang mở” cho từng màn hình; lọc deadline theo cùng quy tắc múi giờ hoặc gắn nhãn hết hạn rõ ràng.

### M7. Đặc tả và hướng dẫn vận hành lệch trạng thái code hiện tại

- **Vị trí:** [README.md](README.md:27), [docs/Usecase & FR.md](docs/Usecase%20%26%20FR.md:35), [docs/TEAM_GUIDE_1.md](docs/TEAM_GUIDE_1.md:16), [docs/NOTIFICATIONS.md](docs/NOTIFICATIONS.md:1), [backend/src/audit](backend/src/audit/audit.service.ts:1), [frontend/src/features/audit](frontend/src/features/audit/AuditLogsPage.tsx:1).
- **Nguyên nhân:** README có placeholder cấu trúc và mô tả scope MVP cũ (21 use case; audit/dashboard/in-app/withdraw là mở rộng), trong khi code hiện có các trang/API tương ứng. README hướng dẫn `docker compose up` như đường khởi động nhưng không ghi rõ backend container tự chạy migrate và frontend/backend chạy dev. TEAM_GUIDE_1 còn ghi Auth đang làm và mô tả lịch sử bàn giao cũ.
- **Ảnh hưởng:** người mới có thể bỏ sót tính năng đã có, thao tác sai kỳ vọng về trạng thái schema, hoặc nhầm hướng dẫn/setup đang đúng; đây là rủi ro vận hành/bảo trì hơn là lỗi runtime.
- **Đề xuất:** chốt tài liệu chuẩn, cập nhật MVP/scope, API và Docker workflow; đánh dấu tài liệu lịch sử/archive để không bị hiểu là trạng thái hiện hành. README đang tham chiếu `TEAM_GUIDE.md` nhưng repo có `TEAM_GUIDE_1.md`, cần sửa link/tên.

### M8. TypeScript backend cho phép `noImplicitAny: false`

- **Vị trí:** [backend/tsconfig.json](backend/tsconfig.json:22), ví dụ abstraction cấu hình ở [backend/src/common/storage/local-storage.service.ts](backend/src/common/storage/local-storage.service.ts:16).
- **Nguyên nhân:** compiler bật `strictNullChecks` nhưng tắt kiểm tra implicit any; cấu hình `StorageConfigProvider.get<T = any>` cũng dùng `any` mặc định.
- **Ảnh hưởng:** tham số/giá trị thiếu kiểu có thể lọt qua build, làm giảm khả năng phát hiện lỗi null/undefined và sai kiểu khi nối các module. Không phát hiện thấy `any` tràn lan qua tìm kiếm, nhưng cấu hình làm rủi ro rộng hơn.
- **Đề xuất:** bật `noImplicitAny` theo từng bước, thay `any` mặc định bằng `unknown` hoặc kiểu cụ thể, xử lý các lỗi compiler phát sinh.

### M9. Nhiều thao tác thay đổi trạng thái Job không dùng kiểm tra trạng thái trong điều kiện ghi

- **Vị trí:** [backend/src/jobs/jobs.service.ts](backend/src/jobs/jobs.service.ts:300), [backend/src/jobs/jobs.service.ts](backend/src/jobs/jobs.service.ts:360), [backend/src/jobs/jobs.service.ts](backend/src/jobs/jobs.service.ts:397), [backend/src/jobs/jobs.service.ts](backend/src/jobs/jobs.service.ts:421), đối chiếu [backend/src/admin/admin.service.ts](backend/src/admin/admin.service.ts:210).
- **Nguyên nhân:** update/submit/close/remove đọc bản ghi, xác minh quyền và trạng thái rồi ghi theo `id` đơn thuần. Admin approve/reject đã dùng điều kiện `status: PENDING` trong update, còn các luồng recruiter không làm tương tự.
- **Ảnh hưởng:** hai request đồng thời có thể ghi đè quyết định mới hơn (ví dụ đóng tin rồi một request sửa/submit dựa trên trạng thái cũ); `submit` và `close` có thể xung đột nhưng không luôn trả Conflict như state machine mong muốn.
- **Đề xuất:** dùng update có điều kiện trạng thái/`updatedAt` hoặc transaction phù hợp và xử lý số dòng cập nhật bằng 0 thành Conflict; giữ quyền sở hữu trong điều kiện truy vấn.

## Nhỏ

### N1. Đặc tả nghiệp vụ và README chưa phải nguồn chuẩn nhất quán

- **Vị trí:** `docs/Usecase & FR.md` phần bảng FR-21, [README.md](README.md:35), [README.md](README.md:78).
- **Nguyên nhân:** FR-21 có logo nhưng giao diện/endpoint công ty hiện nhận `logoUrl` dạng URL, không thấy luồng upload logo; bảng stack ghi React Hook Form + Zod/Tailwind nhưng tài liệu khởi động không nói cấu hình Vite hiện dùng proxy/CORS ra sao. README chứa placeholder tree.
- **Ảnh hưởng:** kỳ vọng tính năng logo upload và setup có thể khác sản phẩm thực tế; nhóm khó xác nhận tiêu chí nghiệm thu.
- **Đề xuất:** phân biệt rõ “URL logo” với upload file, cập nhật stack/triển khai theo hiện trạng và thay placeholder bằng cấu trúc thực.

### N2. Báo cáo review cũ có mục cần kiểm tra lại thay vì áp dụng nguyên văn

- **Vị trí:** [docs/review.md](docs/review.md:5), [docs/review_2.md](docs/review_2.md:1).
- **Nguyên nhân:** review cũ ghi phát hiện và cả trạng thái khắc phục; một số vấn đề như job status bypass, email công khai và trang applicants có vẻ đã được sửa. Cũng có các file đang modified trong working tree liên quan audit/auth/router.
- **Ảnh hưởng:** dùng review cũ làm backlog mà không kiểm tra lại sẽ tạo việc trùng hoặc mô tả sai trạng thái code hiện hành.
- **Đề xuất:** xem `review_3.md` là ảnh chụp hiện tại và đánh dấu từng mục cũ “đã sửa/còn tồn tại/chưa xác minh” trong lần review tiếp theo.

## Đối chiếu chéo và điểm đang được xử lý tốt

- Prisma có unique email và `(candidateId, jobId)`; migration sau đã đổi FK `applications.jobId` sang `ON DELETE RESTRICT`, phù hợp BR-05.
- JWT guard xác minh thuật toán HS256 và đọc lại vai trò/trạng thái khóa từ DB; refresh token lưu hash, xoay vòng và phát hiện reuse theo family; cookie refresh `httpOnly`, `SameSite=Strict`.
- Upload CV có giới hạn 5 MB và kiểm tra chữ ký PDF/OOXML DOCX; download kiểm tra quyền owner/Admin hoặc recruiter có đơn thuộc công ty.
- Các chuyển trạng thái Application và Interview dùng transaction Serializable, lịch sử/thông báo nằm cùng transaction; state machine có kiểm tra vai trò.
- API công khai việc làm lọc APPROVED, soft-delete và deadline; `UpdateJobDto` đã loại `status`, create giới hạn DRAFT/PENDING. Những mục này là khác biệt đáng kể so với một số phát hiện trong `docs/review.md` cũ.
- Frontend route guard theo role; API client giữ access token trong bộ nhớ, dùng refresh cookie và gom request refresh đồng thời. Đây là kiểm soát trải nghiệm/phía client; backend vẫn là lớp phân quyền quyết định.

## Ưu tiên xử lý trước khi sửa

1. Quyết định chính sách xác minh Recruiter và không cấp quyền tuyển dụng cho tài khoản chưa đủ điều kiện.
2. Đóng khe đua khóa tài khoản/refresh; sau đó xử lý nhất quán các điều kiện nghiệp vụ trong luồng apply, xóa CV và trạng thái Job.
3. Loại dữ liệu cá nhân không cần thiết khỏi response công ty; kiểm tra trạng thái FK thực tế giữa schema và migration đã triển khai.
4. Tách cấu hình Docker production khỏi dev, buộc cung cấp secret an toàn và giới hạn cổng dịch vụ.
5. Đồng bộ tài liệu và chạy CI build/lint/unit tests/e2e trong môi trường được phép trước khi chấp nhận sửa.

# Rà soát dự án Recruitment Management System — lần 4

**Ngày:** 21/12/2026  
**Mốc mã nguồn:** `b427f7f`  
**Phạm vi:** backend, frontend, Prisma/migrations, CI và các tài liệu dự án trong `docs/`. Đánh giá tình trạng dựa trên code hiện tại; các lỗi đồng thời bên dưới là rủi ro suy ra từ luồng ghi, chưa được tái hiện bằng kiểm thử tích hợp với PostgreSQL.

## 1. Dự án đã hoàn thành đến đâu

### Tính năng

Các luồng cốt lõi của MVP đã có cả API và giao diện: xác thực/role, hồ sơ công ty và tin tuyển dụng, tìm kiếm/lọc/phân trang, quản trị người dùng và duyệt tin, hồ sơ ứng viên/CV/ứng tuyển, xử lý hồ sơ và lịch phỏng vấn. Các phần mở rộng cũng đã có triển khai: rút đơn, thông báo email và in-app, dashboard, audit log, quản lý công ty tin cậy, tự động ẩn tin theo báo cáo và trang Admin xử lý báo cáo. Cơ sở dữ liệu có migration tương ứng, gồm backfill `approvalSource` cho tin đã duyệt trước đây.

Hai tính năng tùy chọn trong đặc tả chưa triển khai: đặt lại mật khẩu/xác thực email (FR-06/07) và lưu việc yêu thích (FR-16). Tải logo công ty trực tiếp từ máy chưa hoàn tất; hiện có thể nhập URL logo.

### Kiểm tra đã chạy

| Hạng mục | Kết quả |
|---|---:|
| Backend unit tests | 24 suite, 268/268 test đạt |
| Frontend tests | 13 file, 42/42 test đạt |
| Backend build | Đạt |
| Frontend build | Đạt |
| Backend lint | Đạt |
| Frontend lint | Đạt |

Build frontend có cảnh báo bundle JavaScript khoảng 762 kB sau minify (ngưỡng cảnh báo 500 kB). Đây chưa phải lỗi build nhưng nên theo dõi khi triển khai.

## 2. Vấn đề còn lại

### High

#### H1. Báo cáo đồng thời có thể làm hụt ngưỡng tự ẩn tin

- **Bằng chứng:** [job-reports.service.ts](../backend/src/job-reports/job-reports.service.ts#L96) tạo báo cáo và đếm báo cáo `OPEN` trong transaction mặc định; việc cập nhật tin thành `PENDING` chỉ xảy ra nếu lần đếm đó đạt ngưỡng tại [job-reports.service.ts](../backend/src/job-reports/job-reports.service.ts#L112).
- **Tác động:** khi hai báo cáo gần đồng thời đưa tổng số từ 1 lên 3, mỗi transaction có thể chỉ nhìn thấy 2 báo cáo. Cả hai cùng commit nhưng không transaction nào ẩn tin; tin vẫn `APPROVED` dù đã đủ ba báo cáo. Đây làm suy yếu cơ chế bảo vệ cốt lõi của luồng tin cậy.
- **Chủ trì:** **Oanh** (module báo cáo); phối hợp **Nam** (trạng thái tin/công ty).
- **Khuyến nghị:** tuần tự hóa việc đếm và chuyển trạng thái theo tin (ví dụ khóa hàng Job hoặc isolation phù hợp), xử lý conflict có chủ đích và thêm kiểm thử tích hợp PostgreSQL cho các báo cáo đồng thời.

#### H2. Khóa tài khoản và thu hồi refresh token không nguyên tử

- **Bằng chứng:** [admin.service.ts](../backend/src/admin/admin.service.ts#L111) cập nhật `isLocked` rồi mới gọi thu hồi token ở [admin.service.ts](../backend/src/admin/admin.service.ts#L129). Trong luồng refresh, trạng thái user được đọc trước khi claim token và phát hành token mới tại [auth.service.ts](../backend/src/auth/auth.service.ts#L100) và [auth.service.ts](../backend/src/auth/auth.service.ts#L114).
- **Tác động:** một refresh đang chạy có thể đọc trạng thái chưa khóa, trong khi thao tác khóa đã thu hồi token cũ; sau đó refresh tạo token mới. Token sẽ bị guard chặn khi tài khoản vẫn khóa, nhưng có thể hoạt động lại sau khi Admin mở khóa.
- **Chủ trì:** **Tiến** (Auth/RBAC); phối hợp **Nam** (Admin).
- **Khuyến nghị:** đồng bộ thao tác khóa, thu hồi và cấp token bằng transaction/điều kiện cập nhật bảo đảm không phát hành token sau khi tài khoản đã bị khóa; thêm test cạnh tranh giữa refresh và lock.

### Medium

#### M1. Cập nhật trạng thái tin chưa chống ghi đè thao tác đồng thời

- **Bằng chứng:** `update`, `submit` và `close` đọc trạng thái/quyền trước rồi ghi theo `id`, không kèm trạng thái đã đọc trong điều kiện ghi; ví dụ [jobs.service.ts](../backend/src/jobs/jobs.service.ts#L341), [jobs.service.ts](../backend/src/jobs/jobs.service.ts#L384), [jobs.service.ts](../backend/src/jobs/jobs.service.ts#L421) và [jobs.service.ts](../backend/src/jobs/jobs.service.ts#L486).
- **Tác động:** cập nhật tin của Recruiter có thể đè lên thao tác đóng/gỡ tin của Admin nếu hai request chạy đồng thời. Đặc biệt, một lần sửa tin dựa trên trạng thái `APPROVED` có thể ghi lại `PENDING` sau khi Admin gỡ tin.
- **Chủ trì:** **Nam** (Jobs/Admin).
- **Khuyến nghị:** dùng cập nhật có điều kiện theo trạng thái/phiên bản đã đọc và trả `409 Conflict` nếu bản ghi đã đổi; bổ sung test cho cạnh tranh giữa sửa/đóng/gỡ tin.

#### M2. Ứng tuyển kiểm tra điều kiện tin trước transaction tạo đơn

- **Bằng chứng:** trạng thái, hạn tin và đơn trùng được kiểm tra trước transaction tại [applications.service.ts](../backend/src/applications/applications.service.ts#L49); transaction sau đó chỉ tạo application và lịch sử tại [applications.service.ts](../backend/src/applications/applications.service.ts#L89).
- **Tác động:** Recruiter có thể đóng tin hoặc Admin có thể gỡ/xóa mềm tin sau bước kiểm tra nhưng trước khi đơn được tạo. Khi đó có thể phát sinh đơn cho tin không còn nhận hồ sơ, trái BR-03.
- **Chủ trì:** **Oanh** (Applications).
- **Khuyến nghị:** đưa điều kiện tin còn mở vào cùng transaction với việc tạo đơn, hoặc dùng cập nhật/khóa có điều kiện để xác nhận trạng thái trước khi commit; giữ unique constraint hiện tại để chống đơn trùng.

#### M3. Docker Compose là cấu hình phát triển, không an toàn để dùng nguyên trạng khi triển khai

- **Bằng chứng:** [docker-compose.yml](../docker-compose.yml#L8) có mật khẩu PostgreSQL mặc định; [docker-compose.yml](../docker-compose.yml#L28) có JWT secret mặc định; các dịch vụ công khai cổng host (ví dụ [docker-compose.yml](../docker-compose.yml#L33)) và backend chạy `NODE_ENV: development` tại [docker-compose.yml](../docker-compose.yml#L25). [backend/Dockerfile](../backend/Dockerfile#L14) khởi chạy `start:dev`.
- **Tác động:** nếu dùng cấu hình mẫu để chạy trên máy chủ có thể lộ DB/API với thông tin xác thực mặc định và chạy ứng dụng ở chế độ phát triển.
- **Chủ trì:** **Tiến** (hạ tầng).
- **Khuyến nghị:** ghi rõ Compose hiện chỉ dành cho local; trước triển khai cần cấu hình production riêng, bắt buộc secret từ môi trường an toàn, không mở cổng DB công khai nếu không cần và chạy `start:prod`.

#### M4. CI chưa chạy frontend tests hoặc backend e2e

- **Bằng chứng:** [ci.yml](../.github/workflows/ci.yml) chạy backend lint/unit test/build và frontend lint/build, nhưng không chạy `npm run test` ở frontend hoặc `npm run test:e2e` ở backend.
- **Tác động:** test frontend đang đạt ở máy local nhưng lỗi hồi quy có thể lọt qua Pull Request; các luồng tích hợp API/DB cũng không được kiểm tra tự động.
- **Chủ trì:** **Tiến** (pipeline); các thành viên bổ sung/duy trì test cho module mình.
- **Khuyến nghị:** thêm frontend test vào CI; cân nhắc chạy e2e với PostgreSQL service trong workflow, ít nhất cho các luồng đăng nhập, ứng tuyển và xử lý báo cáo.

### Low

#### L1. Chưa có chức năng tải logo công ty lên

- **Bằng chứng:** [RecruiterCompanyPage.tsx](../frontend/src/pages/RecruiterCompanyPage.tsx#L129) vẫn ghi TODO; giao diện hiện cho nhập URL logo.
- **Tác động:** yêu cầu logo công ty dùng được qua URL, nhưng chưa đáp ứng luồng tải file trực tiếp như định hướng StorageService trong tài liệu phân công.
- **Chủ trì:** **Nam** (Company/UI); phối hợp **Oanh** (StorageService).
- **Khuyến nghị:** nếu upload file nằm trong tiêu chí nghiệm thu, nối upload với StorageService và kiểm tra loại/kích thước ở backend; nếu không, cập nhật tài liệu nêu rõ chỉ hỗ trợ URL.

#### L2. README và hướng dẫn khởi động còn dấu vết template/cũ

- **Bằng chứng:** [README.md](../README.md#L34) vẫn ghi phạm vi MVP 21/27 và liệt kê một số chức năng đã có như “mở rộng sau MVP”; phần cấu trúc còn placeholder ở [README.md](../README.md#L66). README tham chiếu `TEAM_GUIDE.md`, trong khi tài liệu hiện có là [TEAM_GUIDE_1.md](./TEAM_GUIDE_1.md).
- **Tác động:** người mới có thể hiểu sai phạm vi đã hoàn thành hoặc không tìm thấy hướng dẫn được liên kết.
- **Chủ trì:** **Tiến** (tài liệu khởi tạo); các chủ module xác nhận mô tả tính năng.
- **Khuyến nghị:** cập nhật trạng thái MVP/extension, bỏ placeholder cấu trúc và sửa đường dẫn tài liệu.

## 3. Các vấn đề cũ đã được xác nhận xử lý

Đối chiếu với [review.md](./review.md) và [review_2.md](./review_2.md): các lỗi trước đây về tự duyệt tin qua DTO, sửa tin làm rơi về DRAFT, luồng ứng tuyển từ trang việc làm, quyền chuyển `WITHDRAWN`, phân trang, email Recruiter công khai, xóa dây chuyền đơn ứng tuyển và nhiều lỗi nhỏ quanh CV/thông báo đã có thay đổi tương ứng trong code hiện tại. Những mục đó không được lặp lại thành backlog mới ở đây.

## 4. Kết luận

Dự án đã hoàn thành phần lớn chức năng nghiệp vụ chính và các phần mở rộng tin cậy/báo cáo; code hiện build, lint và toàn bộ unit test hiện có đều đạt. Trước khi xem là ổn định để triển khai, nên ưu tiên xử lý hai rủi ro High về ngưỡng tự ẩn báo cáo và race giữa khóa tài khoản với refresh token; tiếp theo là khóa cạnh tranh trạng thái tin/ứng tuyển và mở rộng kiểm thử tự động trong CI.

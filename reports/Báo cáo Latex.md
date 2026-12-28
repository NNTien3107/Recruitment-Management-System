# Báo cáo Latex

Tài liệu này là khung báo cáo có sẵn nội dung cho phần Tiến phụ trách (Auth, RBAC, hạ tầng và audit log), bảng phân công và các phụ lục. Các phần nghiệp vụ do Nam, Oanh và Thành phụ trách được giữ làm vị trí điền nội dung, tránh mô tả thay khi chưa được chủ module xác nhận.

Sao chép mã vào tệp `.tex`, điền các thông tin còn để trong ngoặc vuông và biên dịch bằng **pdfLaTeX** (chạy hai lần để cập nhật mục lục). Cấu hình dùng UTF-8, T5 và Babel để hỗ trợ tiếng Việt. Các khung hình trống ghi rõ số thứ tự và nội dung cần chèn; chỉ thay bằng ảnh/sơ đồ/log kiểm chứng thực tế. Nội dung kỹ thuật được đối chiếu với README, `docs/Phân chia công việc.md`, `docs/Tech Stack.md` và mã nguồn tại `backend/src/auth`, `backend/src/audit`, `backend/src/common`, `backend/src/main.ts`, `backend/prisma/schema.prisma`, `.github/workflows/ci.yml`.

```latex
\documentclass[12pt,a4paper,oneside]{report}

\usepackage[a4paper,top=2.5cm,bottom=2.5cm,left=3cm,right=2cm]{geometry}
\usepackage[utf8]{inputenc}
\usepackage[T5]{fontenc}
\usepackage[vietnamese]{babel}
\usepackage{vntex}
\usepackage{setspace}
\onehalfspacing
\usepackage{graphicx}
\usepackage{float}
\usepackage{booktabs}
\usepackage{longtable}
\usepackage{array}
\usepackage{enumitem}
\usepackage{caption}
\usepackage{subcaption}
\usepackage{titlesec}
\usepackage{hyperref}
\hypersetup{
  colorlinks=true,
  linkcolor=black,
  citecolor=black,
  urlcolor=blue,
  pdftitle={Báo cáo Recruitment Management System},
  pdfauthor={[Tên nhóm]}
}
\setlength{\parindent}{1.25cm}
\setlength{\parskip}{0.25em}

\begin{document}

% Trang bìa
\begin{titlepage}
  \centering
  {\large [TÊN TRƯỜNG]}\\[0.3cm]
  {\large [TÊN KHOA / BỘ MÔN]}\\[2cm]

  {\Large \textbf{BÁO CÁO [TÊN HỌC PHẦN]}}\\[0.8cm]
  {\large ĐỀ TÀI}\\[0.3cm]
  {\LARGE \textbf{HỆ THỐNG QUẢN LÝ TUYỂN DỤNG}}\\[0.2cm]
  {\Large \textbf{RECRUITMENT MANAGEMENT SYSTEM}}\\[1.5cm]

  \begin{flushleft}
    \hspace{3cm}\textbf{Giảng viên hướng dẫn:} [Họ tên giảng viên]\\[0.3cm]
    \hspace{3cm}\textbf{Nhóm sinh viên:}\\
    \hspace{3.5cm}1. Tiến -- [MSSV]\\
    \hspace{3.5cm}2. Nam -- [MSSV]\\
    \hspace{3.5cm}3. Oanh -- [MSSV]\\
    \hspace{3.5cm}4. Thành -- [MSSV]
  \end{flushleft}

  \vfill
  {\large [ĐỊA ĐIỂM], [THÁNG NĂM]}
\end{titlepage}

\pagenumbering{roman}

\chapter*{Lời mở đầu}
\addcontentsline{toc}{chapter}{Lời mở đầu}

Trong quy trình tuyển dụng, ứng viên cần tìm kiếm cơ hội phù hợp và theo dõi hồ sơ, trong khi nhà tuyển dụng cần quản lý tin tuyển dụng, ứng viên và lịch phỏng vấn. Đề tài Recruitment Management System xây dựng một ứng dụng web để hỗ trợ các hoạt động này, đồng thời cung cấp chức năng quản trị tài khoản, duyệt tin và xử lý báo cáo vi phạm.

Hệ thống sử dụng React và Vite ở phía giao diện, NestJS cung cấp API, PostgreSQL lưu trữ dữ liệu và Prisma làm ORM. Thiết kế tập trung vào phân tích yêu cầu, phân quyền theo vai trò, quy trình trạng thái của tin tuyển dụng và hồ sơ ứng tuyển, cùng tính toàn vẹn dữ liệu. Các chức năng và kết quả kiểm thử trong báo cáo cần được hiểu theo đúng phạm vi đã triển khai và bằng chứng nhóm đính kèm; các chức năng chưa triển khai được nêu riêng ở phần hạn chế.

Nhóm xin trân trọng cảm ơn [ghi tên giảng viên và những người đã hỗ trợ nếu nhóm xác nhận nội dung này]. Phần cam đoan về tính trung thực và nguồn tham khảo được bổ sung theo mẫu của học phần sau khi nhóm hoàn tất, rà soát và thống nhất báo cáo.

\noindent\textbf{Từ khóa:} tuyển dụng, ứng viên, tin tuyển dụng, React, NestJS, PostgreSQL.

\tableofcontents
\listoffigures
\listoftables

\chapter*{Danh mục từ viết tắt}
\addcontentsline{toc}{chapter}{Danh mục từ viết tắt}
\begin{longtable}{p{0.2\textwidth} p{0.72\textwidth}}
  \toprule
  \textbf{Từ viết tắt} & \textbf{Diễn giải}\\
  \midrule
  API & Application Programming Interface -- Giao diện lập trình ứng dụng\\
  ERD & Entity-Relationship Diagram -- Sơ đồ thực thể - quan hệ\\
  FR & Functional Requirement -- Yêu cầu chức năng\\
  JWT & JSON Web Token\\
  RBAC & Role-Based Access Control -- Phân quyền theo vai trò\\
  REST & Representational State Transfer\\
  UC & Use Case -- Ca sử dụng\\
  [Bổ sung] & [Diễn giải]\\
  \bottomrule
\end{longtable}

\chapter*{Bảng phân công công việc}
\addcontentsline{toc}{chapter}{Bảng phân công công việc}
\begin{longtable}{p{0.08\textwidth} p{0.17\textwidth} p{0.33\textwidth} p{0.28\textwidth}}
  \toprule
  \textbf{STT} & \textbf{Thành viên} & \textbf{Phạm vi phụ trách} & \textbf{Use case / yêu cầu}\\
  \midrule
  1 & Tiến & Auth, RBAC, hạ tầng, audit log; tổng hợp phần mở đầu/cơ sở chung và biên tập tích hợp theo phân công báo cáo. & UC01--04, UC25; FR-01--05, FR-35; BR-01, BR-06.\\
  2 & Nam & Company, Jobs, Search, Admin, công ty tin cậy; phần Jobs/Admin của UC29. & UC05, UC06, UC13--15, UC21--23, phần UC29; FR-17--24, FR-31--33, FR-38; BR-04, BR-05, BR-08--11.\\
  3 & Oanh & Candidate, CV, Applications, tiếp nhận báo cáo; phần báo cáo của UC29. & UC07--11, UC16--18, UC28, phần UC29; FR-08--13, FR-25--27, FR-36--37; BR-02, BR-03, BR-10.\\
  4 & Thành & Interviews, Email, Notification và Dashboard. & UC12, UC19, UC20, UC24, UC26, UC27; FR-14, FR-15, FR-28--30, FR-34; BR-07.\\
  -- & Cả nhóm & Rà soát chéo, xác nhận sơ đồ liên module, kiểm thử tích hợp, hoàn thiện báo cáo và demo. & Xác nhận các luồng liên module và kết quả trước khi chốt.\\
  \bottomrule
\end{longtable}

\clearpage
\pagenumbering{arabic}

\chapter{Tổng quan đề tài}
\section{Bối cảnh và lý do chọn đề tài}
Tuyển dụng trực tuyến bao gồm nhiều bước liên tiếp: công bố nhu cầu tuyển dụng, tiếp nhận hồ sơ, xem xét ứng viên, trao đổi kết quả và sắp xếp phỏng vấn. Khi các thông tin này được quản lý rời rạc, ứng viên khó theo dõi tiến độ còn nhà tuyển dụng khó tổng hợp hồ sơ theo từng vị trí. Đề tài xây dựng một hệ thống web tập trung các bước trên, với các vai trò Candidate, Recruiter và Admin; Guest có thể tìm kiếm và xem các tin đang được công khai.

Một yêu cầu nghiệp vụ đáng chú ý là tin tuyển dụng không mặc nhiên hiển thị ngay sau khi nhà tuyển dụng tạo. Hệ thống có trạng thái duyệt và các quy tắc bổ sung cho công ty tin cậy; ứng viên có thể báo cáo tin, còn Admin xử lý hàng đợi báo cáo. Thiết kế này nhằm cân bằng giữa khả năng đăng tin và hoạt động kiểm duyệt.
\section{Bài toán và mục tiêu}
Mục tiêu của đề tài là xây dựng một ứng dụng web hỗ trợ các nhóm người dùng thực hiện nghiệp vụ tuyển dụng trên cùng một nền tảng:
\begin{itemize}
  \item Guest tìm kiếm, lọc và xem chi tiết tin tuyển dụng công khai.
  \item Candidate quản lý hồ sơ và CV, ứng tuyển, xem lịch sử; các chức năng mở rộng gồm rút đơn, xem thông báo/lịch phỏng vấn và báo cáo tin vi phạm.
  \item Recruiter quản lý thông tin công ty và tin tuyển dụng, theo dõi hồ sơ ứng viên, cập nhật trạng thái và tổ chức phỏng vấn.
  \item Admin quản lý người dùng, xử lý tin và báo cáo; hệ thống có audit log và các màn hình dashboard theo phạm vi đã triển khai.
\end{itemize}

Các mục tiêu thiết kế gồm xác thực và kiểm soát quyền tại backend, duy trì các ràng buộc nghiệp vụ ở cả tầng service và cơ sở dữ liệu, bảo vệ tệp CV bằng kiểm tra quyền tải xuống, và chia backend thành các module để các phần nghiệp vụ có thể phát triển độc lập trong cùng ứng dụng.
\section{Đối tượng sử dụng và phạm vi}
Các actor của hệ thống gồm Guest, Candidate, Recruiter và Admin. Tài liệu dự án quy định mỗi tài khoản Recruiter gắn với một công ty; gửi email là chức năng hệ thống, không phải actor độc lập.

README mô tả MVP ban đầu gồm 21 use case trong 27 use case cốt lõi, đồng thời ghi nhận một số phần mở rộng đã được triển khai như rút đơn, thông báo in-app, dashboard, audit log, xem lịch phỏng vấn, công ty tin cậy và báo cáo tin vi phạm (UC28--29). Đặt lại mật khẩu, xác thực email và lưu việc làm yêu thích (FR-06, FR-07, FR-16) chưa triển khai; logo công ty được nhập bằng URL và chưa hỗ trợ tải ảnh trực tiếp lên. Phạm vi này cần được giữ thống nhất trong phần kết quả và hạn chế của báo cáo.
\section{Phương pháp và phạm vi thực hiện}
Nhóm đặc tả hệ thống bằng actor, use case, yêu cầu chức năng (FR) và quy tắc nghiệp vụ (BR); thiết kế kiến trúc web, API REST, mô hình dữ liệu quan hệ và các luồng trạng thái; hiện thực frontend/backend; sau đó kiểm thử bằng các bộ test của từng phần và quy trình CI. Báo cáo phân biệt mô tả thiết kế với kết quả thực nghiệm: kết quả test, hiệu năng hoặc triển khai chỉ được ghi nhận khi nhóm có log hoặc đầu ra kiểm chứng được.
\section{Sản phẩm và đóng góp}
Sản phẩm là ứng dụng web có frontend React/Vite và backend NestJS, sử dụng PostgreSQL qua Prisma. Các nhóm chức năng bao gồm tìm kiếm việc làm, quản lý công ty/tin, xử lý hồ sơ, phỏng vấn, quản trị và thông báo. Đóng góp phân tích--thiết kế tập trung ở mô hình vai trò, state machine của tin và hồ sơ, lược đồ dữ liệu và quy tắc công ty tin cậy/báo cáo vi phạm. Chương 4 sẽ trình bày kết quả kiểm thử cụ thể có bằng chứng.
\section{Bố cục báo cáo}
Chương 1 giới thiệu bài toán và phạm vi; Chương 2 tóm tắt cơ sở phương pháp và công nghệ; Chương 3 trình bày phân tích yêu cầu và thiết kế hệ thống; Chương 4 mô tả hiện thực, kiểm thử và đánh giá; Chương 5 tổng kết kết quả, hạn chế và hướng phát triển.

\chapter{Cơ sở lý thuyết và công nghệ}
\section{Cơ sở phân tích và thiết kế hệ thống}
Actor biểu diễn vai trò tương tác với hệ thống; use case mô tả mục tiêu của actor và luồng tương tác để đạt mục tiêu đó. Yêu cầu chức năng nêu hành vi hệ thống, còn yêu cầu phi chức năng nêu các thuộc tính chất lượng như bảo mật, toàn vẹn và hiệu năng. Trong báo cáo, sơ đồ Use Case mô tả ranh giới chức năng; sơ đồ tuần tự mô tả trao đổi thông điệp; sơ đồ trạng thái mô tả vòng đời của tin tuyển dụng và hồ sơ ứng tuyển; ERD biểu diễn cấu trúc dữ liệu và quan hệ.
\section{Kiến trúc ứng dụng web và REST API}
Ứng dụng tách giao diện frontend khỏi backend API. Frontend React gửi yêu cầu HTTP/JSON tới API NestJS; backend xác thực/ủy quyền, kiểm tra dữ liệu, thực thi nghiệp vụ và truy cập PostgreSQL qua Prisma. NestJS tổ chức các chức năng thành module; controller nhận request và gọi service, còn service xử lý nghiệp vụ. API được mô tả bằng Swagger. Đây là ứng dụng phân chia module trong một backend, không phải kiến trúc microservices.
\section{Xác thực và phân quyền}
Hệ thống sử dụng JWT access token và refresh token. README cấu hình access token có thời hạn 15 phút, refresh token 7 ngày và truyền refresh token trong cookie \texttt{httpOnly}; cơ sở dữ liệu chỉ lưu giá trị băm của refresh token. Backend băm mật khẩu bằng Argon2. Khi làm mới phiên, refresh token được xoay vòng; token đã bị thu hồi nhưng tiếp tục được sử dụng sẽ kích hoạt thu hồi cả family token tương ứng. Luồng xoay token dùng transaction và khóa hàng người dùng để đồng bộ với thao tác khóa tài khoản.

Phân quyền dựa trên ba vai trò lưu trong cơ sở dữ liệu: CANDIDATE, RECRUITER và ADMIN. Decorator \texttt{@Auth(...roles)} kết hợp \texttt{JwtAuthGuard} và \texttt{RolesGuard}; guard xác thực access token theo thuật toán HS256, đọc lại role và trạng thái khóa từ database thay vì tin vai trò có trong token, rồi kiểm tra quyền yêu cầu. \texttt{@CurrentUser()} cung cấp danh tính đã xác thực cho handler.
\section{Cơ sở dữ liệu quan hệ và giao dịch}
PostgreSQL lưu các thực thể và quan hệ nghiệp vụ. Prisma schema định nghĩa model, enum, khóa và index; migration lưu lịch sử thay đổi cấu trúc. Một số ràng buộc thể hiện trực tiếp ở database gồm email duy nhất, token hash duy nhất, mỗi Candidate chỉ có một đơn trên một tin qua unique \texttt{(candidateId, jobId)}, và quan hệ tin--đơn không cho xóa tin đang được tham chiếu. Transaction được sử dụng ở các thao tác cần ghi nhiều bản ghi nhất quán, ví dụ xoay refresh token và khóa tài khoản/thu hồi token.
\section{Công nghệ giao diện, tệp và thông báo}
Stack theo README gồm React + Vite, React Router, TanStack Query, React Hook Form + Zod và Tailwind CSS ở frontend; NestJS ở backend; PostgreSQL và Prisma cho dữ liệu. Tệp được lưu trên local disk thông qua abstraction \texttt{StorageService}; API CV kiểm tra quyền truy cập. Email được gửi qua Nodemailer/SMTP; Mailtrap được ghi nhận là lựa chọn môi trường phát triển. Bộ kiểm thử được khai báo gồm Jest + Supertest cho backend và Vitest + Testing Library cho frontend.
\section{Lựa chọn công nghệ và đánh đổi}
Nhóm sử dụng TypeScript ở frontend và backend để thống nhất ngôn ngữ; NestJS cung cấp module, guard, pipe và dependency injection; PostgreSQL phù hợp với các quan hệ và ràng buộc của nghiệp vụ tuyển dụng. Dự án chủ động không dùng microservices, Redis, message queue, GraphQL hoặc Kubernetes vì tài liệu dự án đánh giá các thành phần này chưa cần thiết ở quy mô hiện tại. Compose phát triển được tách biệt với cấu hình triển khai production; không sử dụng cấu hình local làm bằng chứng rằng hệ thống đã triển khai production.

\chapter{Phân tích yêu cầu và thiết kế hệ thống}
\section{Hiện trạng, vấn đề và phạm vi hệ thống}
Hệ thống bao phủ các bước từ tìm kiếm tin đến xử lý hồ sơ và phỏng vấn. Guest/Candidate truy cập các tin APPROVED còn hiệu lực; Recruiter quản lý công ty, tin và hồ sơ của các tin thuộc phạm vi mình; Admin thực hiện tác vụ quản trị. SMTP được dùng như dịch vụ ngoài cho email, còn tệp CV được lưu thông qua lớp trừu tượng lưu trữ hiện cài đặt trên local disk. Phạm vi chức năng và các điểm chưa triển khai được liệt kê tại Chương 1, không giả định có tích hợp ngoài nào khác nếu chưa được xác nhận.
\section{Actor và phân quyền}
\begin{longtable}{p{0.15\textwidth} p{0.72\textwidth}}
  \toprule
  \textbf{Actor} & \textbf{Trách nhiệm chính theo tài liệu dự án}\\
  \midrule
  Guest & Tìm kiếm và xem tin công khai; đăng ký, đăng nhập.\\
  Candidate & Quản lý hồ sơ/CV, ứng tuyển và theo dõi hồ sơ; thực hiện các chức năng mở rộng được cấp quyền như rút đơn, xem thông báo/lịch phỏng vấn và báo cáo tin.\\
  Recruiter & Quản lý công ty và tin của công ty; xem và cập nhật hồ sơ ứng viên cho tin mình quản lý; quản lý lịch phỏng vấn.\\
  Admin & Quản lý người dùng, xử lý tin và báo cáo, xem chức năng quản trị/audit log.\\
  \bottomrule
\end{longtable}

Backend thực thi phân quyền tại endpoint bằng \texttt{@Auth()} và guard. Việc ẩn/hiện nút ở frontend không thay thế kiểm tra quyền phía server. Controller lấy danh tính qua \texttt{@CurrentUser()}, trong khi service nghiệp vụ cần kiểm tra quyền sở hữu tài nguyên như công ty, tin và hồ sơ.
\section{Đặc tả yêu cầu}
\subsection{Yêu cầu chức năng}
\begin{longtable}{p{0.16\textwidth} p{0.70\textwidth}}
  \toprule
  \textbf{Mã} & \textbf{Yêu cầu Auth thuộc phạm vi Tiến}\\
  \midrule
  FR-01 & Đăng ký tài khoản Candidate hoặc Recruiter bằng email và mật khẩu.\\
  FR-02 & Đăng nhập và cấp phiên xác thực cho người dùng.\\
  FR-03 & Đăng xuất và thu hồi refresh token.\\
  FR-04 & Làm mới access token bằng refresh token.\\
  FR-05 & Không cho tài khoản bị khóa đăng nhập hoặc tiếp tục sử dụng phiên.\\
  FR-35 & Admin xem nhật ký hoạt động theo quyền được cấp.\\
  \bottomrule
\end{longtable}

Các nhóm FR về Company/Jobs/Admin, Candidate/CV/Applications/Reports và Interviews/Notification/Dashboard do Nam, Oanh và Thành bổ sung theo phân công ở phần đầu báo cáo.
\subsection{Yêu cầu phi chức năng}
Các yêu cầu phi chức năng cần được đánh giá bằng bằng chứng: bảo mật (xác thực, phân quyền, bảo vệ token và CV), toàn vẹn (ràng buộc dữ liệu và transaction), hiệu năng (phép đo tìm kiếm/API nếu nhóm thực hiện), khả năng bảo trì (module hóa và migration), và khả dụng trong môi trường demo. Không gán mức SLA hoặc kết quả hiệu năng khi chưa có tiêu chí và phép đo được xác nhận.
\subsection{Quy tắc nghiệp vụ}
Các quy tắc nghiệp vụ theo đặc tả hiện hành gồm: BR-01 email duy nhất; BR-02 mỗi ứng viên chỉ nộp một đơn cho mỗi tin; BR-03 chỉ ứng tuyển tin đủ điều kiện công khai/đang mở và chưa hết hạn; BR-04 Recruiter cần có công ty trước khi đăng tin; BR-05 không xóa cứng tin đã có đơn; BR-06 vô hiệu refresh token khi khóa tài khoản; BR-07 giới hạn điều kiện tạo lịch phỏng vấn; BR-08 tin đã duyệt sửa nội dung quan trọng cần được duyệt lại, trừ nhánh tin cậy; BR-09 tin của công ty tin cậy có thể được tự động duyệt; BR-10 đạt ngưỡng báo cáo từ các ứng viên khác nhau thì tin tự ẩn; BR-11 đánh giá điều kiện cấp tin cậy dựa trên tin sạch, vi phạm và trạng thái khóa tin cậy. Chi tiết module chịu trách nhiệm và cách kiểm thử được trình bày tại các phần tương ứng, không suy ra kết quả test chỉ từ đặc tả.
\section{Mô hình Use Case}
[Sơ đồ tổng thể, danh mục UC, đặc tả luồng chính và ngoại lệ.]
\section{Thiết kế kiến trúc tổng thể}
\subsection{Kiến trúc ứng dụng}
Kiến trúc logic gồm frontend React/Vite, backend NestJS, cơ sở dữ liệu PostgreSQL truy cập qua Prisma, lưu tệp qua \texttt{StorageService} và gửi email qua SMTP. NestJS gom các năng lực vào module (Auth, Users, Jobs, Applications, Interviews, Notifications, Audit và các module liên quan). Request đi vào API dưới tiền tố \texttt{/api}; riêng endpoint health được loại khỏi tiền tố này. API có tài liệu Swagger tại \texttt{/api/docs}.

\begin{figure}[H]
  \centering
  \fbox{\parbox[c][4.5cm][c]{0.88\textwidth}{\centering
    \textbf{Hình 3.1 -- Sơ đồ kiến trúc tổng thể}\\[0.4cm]
    Chèn sơ đồ đã đối chiếu mã nguồn: React/Vite $\rightarrow$ NestJS modules/API $\rightarrow$ Prisma/PostgreSQL; thể hiện SMTP và StorageService/local disk là tích hợp.}}
  \caption{Kiến trúc logic của Recruitment Management System.}
  \label{fig:architecture}
\end{figure}

\subsection{Phân hệ nền tảng do Tiến phụ trách}
Theo bảng phân công, Tiến phụ trách Auth, RBAC, hạ tầng nền tảng và audit log. Backend khai báo cấu hình môi trường qua \texttt{ConfigModule}; biến cấu hình được kiểm tra bằng Zod trước khi ứng dụng khởi động. Ứng dụng cài đặt \texttt{ValidationPipe} toàn cục với whitelist, từ chối thuộc tính không khai báo trong DTO và chuyển đổi kiểu phù hợp. Response interceptor bọc kết quả thành dạng thống nhất; exception filter định dạng lỗi HTTP/Prisma. Global rate limit mặc định là 100 request mỗi phút theo IP, còn đăng nhập có giới hạn riêng 5 lần mỗi phút.

Ở tầng HTTP, \texttt{main.ts} bật Helmet, CORS theo danh sách \texttt{CORS\_ORIGINS} với credentials để hỗ trợ cookie, cookie parser và tiền tố API. Swagger được khởi tạo từ metadata NestJS. Đây là các cấu hình của ứng dụng; chúng không đồng nghĩa với việc dự án đã được triển khai công khai hoặc đạt chứng nhận bảo mật.
\section{Thiết kế cơ sở dữ liệu}
Hệ thống dùng PostgreSQL với các model Prisma. Lược đồ tổng thể gồm các nhóm dữ liệu tài khoản/phiên, công ty/tin/báo cáo, hồ sơ/CV/đơn/lịch sử, phỏng vấn, thông báo và audit log. Tiến chịu trách nhiệm giải thích các thực thể nền tảng \texttt{User}, \texttt{RefreshToken} và \texttt{AuditLog}; các chủ module liên quan cần xác nhận ERD và thuộc tính nghiệp vụ của các thực thể còn lại.

\begin{longtable}{p{0.18\textwidth} p{0.68\textwidth}}
  \toprule
  \textbf{Thực thể} & \textbf{Vai trò trong phân hệ nền tảng}\\
  \midrule
  \texttt{User} & Tài khoản, email duy nhất, password hash, role và trạng thái khóa; liên kết tới refresh token, audit log và hồ sơ theo vai trò.\\
  \texttt{RefreshToken} & Lưu token hash duy nhất, user, family, thời hạn và thời điểm thu hồi; không lưu chuỗi refresh token thô.\\
  \texttt{AuditLog} & Lưu actor (có thể rỗng), action, loại/ID đối tượng, metadata JSON, IP, user-agent và thời điểm; có index phục vụ lọc theo thời gian, actor, action và đối tượng.\\
  \bottomrule
\end{longtable}

Các quan hệ và thuộc tính ở bảng này được rút từ \texttt{backend/prisma/schema.prisma}; ERD tổng thể cần được cập nhật đồng bộ theo schema thực tế trước khi nộp.
\section{Thiết kế quy trình và trạng thái}
\subsection{Xác thực, refresh và khóa tài khoản}
Đăng ký nhận email, mật khẩu và họ tên; DTO chỉ cho phép tự đăng ký vai trò Candidate hoặc Recruiter, vai trò Admin không được cung cấp qua endpoint đăng ký. Mật khẩu được băm bằng Argon2. Đăng nhập kiểm tra mật khẩu, từ chối tài khoản bị khóa, cấp access token và refresh token; controller đặt refresh token trong cookie \texttt{httpOnly}, \texttt{SameSite=Strict}, đường dẫn \texttt{/api/auth}, thời hạn theo cấu hình (mặc định 7 ngày) và chỉ đặt cờ \texttt{secure} khi \texttt{NODE\_ENV=production}. Access token mặc định có thời hạn 900 giây (15 phút).

Khi refresh, backend tra token bằng SHA-256 hash, kiểm tra thời hạn/trạng thái, thu hồi token cũ và tạo token mới trong transaction. Refresh token được sinh ngẫu nhiên, có \texttt{familyId}; khi token đã thu hồi bị dùng lại, hệ thống thu hồi các token còn hiệu lực trong family và ghi sự kiện audit. Với email không tồn tại, service vẫn thực hiện xác minh bằng một hash giả để giảm khác biệt thời gian; lỗi email/mật khẩu không hợp lệ dùng chung thông báo. Guard xác minh Bearer access token theo HS256 rồi đọc trạng thái role/locked mới nhất từ database. Admin khóa người dùng trong transaction cùng thao tác thu hồi mọi refresh token (BR-06). Đăng xuất thu hồi refresh token tương ứng và xóa cookie phía trình duyệt.

\begin{figure}[H]
  \centering
  \fbox{\parbox[c][4.5cm][c]{0.88\textwidth}{\centering
    \textbf{Hình 3.2 -- Sơ đồ tuần tự Auth}\\[0.4cm]
    Chèn sequence diagram do nhóm vẽ từ luồng thực tế: đăng nhập, access token/cookie, refresh rotation, logout và nhánh tài khoản bị khóa.}}
  \caption{Luồng đăng nhập và làm mới phiên.}
  \label{fig:auth-sequence}
\end{figure}

\subsection{Kiểm soát quyền RBAC}
Decorator \texttt{@Auth(...roles)} gắn \texttt{JwtAuthGuard} trước \texttt{RolesGuard}. Guard thứ nhất xác minh chữ ký access token và trạng thái User trong PostgreSQL; guard thứ hai đối chiếu role cần thiết với role lấy từ database. Nếu thiếu/sai token, API trả lỗi xác thực; nếu tài khoản bị khóa hoặc không đủ quyền, request bị từ chối tương ứng. Quyền chi tiết cho từng endpoint được ghi trong bảng API của phụ lục, không suy ra chỉ từ tên trang frontend.

\begin{figure}[H]
  \centering
  \fbox{\parbox[c][3.8cm][c]{0.88\textwidth}{\centering
    \textbf{Hình 3.3 -- Minh chứng phân quyền}\\[0.4cm]
    Chèn ảnh Swagger hoặc kiểm thử API cho phép truy cập đúng vai trò và từ chối vai trò không phù hợp; che token và dữ liệu cá nhân.}}
  \caption{Minh chứng kiểm soát quyền ở backend.}
  \label{fig:rbac-evidence}
\end{figure}

\subsection{Vòng đời tin tuyển dụng}
[State diagram DRAFT, PENDING, APPROVED, CLOSED, REJECTED.]
\subsection{Ứng tuyển và xử lý trạng thái hồ sơ}
[State diagram, quyền Candidate/Recruiter và lịch sử trạng thái.]
\subsection{Phỏng vấn và thông báo}
[Sequence tạo/đổi/hủy lịch và gửi thông báo.]
\subsection{Công ty tin cậy và báo cáo vi phạm}
[Luồng BR-09/10/11, TAKEDOWN/DISMISS.]
\section{Thiết kế API và hợp đồng dữ liệu}
\subsection{API Auth và Audit}
Các endpoint Auth và Audit được khai báo trong controller như sau; mọi đường dẫn dưới đây có tiền tố \texttt{/api}, ngoại trừ health:
\begin{longtable}{p{0.11\textwidth} p{0.34\textwidth} p{0.19\textwidth} p{0.25\textwidth}}
  \toprule
  \textbf{Method} & \textbf{Đường dẫn} & \textbf{Quyền} & \textbf{Mục đích}\\
  \midrule
  POST & \texttt{/api/auth/register} & Công khai & Đăng ký Candidate hoặc Recruiter.\\
  POST & \texttt{/api/auth/login} & Công khai & Đăng nhập; trả access token và đặt refresh token trong cookie.\\
  POST & \texttt{/api/auth/refresh} & Cookie phiên & Xoay refresh token, trả access token mới.\\
  POST & \texttt{/api/auth/logout} & Cookie phiên & Thu hồi refresh token và xóa cookie.\\
  GET & \texttt{/api/auth/me} & Đã xác thực & Lấy thông tin tài khoản hiện tại.\\
  GET & \texttt{/api/admin/audit-logs} & ADMIN & Xem nhật ký có lọc và phân trang.\\
  \bottomrule
\end{longtable}

Response thành công được interceptor bọc trong cấu trúc \texttt{success/data}; response phân trang thêm \texttt{meta}. Exception filter chuẩn hóa lỗi HTTP và các lỗi Prisma đã được ánh xạ. Chi tiết DTO và query lọc cần đối chiếu Swagger ở phiên bản chạy kiểm thử.
\section{Thiết kế bảo mật và xử lý dữ liệu}
Các biện pháp hiện diện trong mã gồm Argon2 cho mật khẩu; access token HS256; refresh token ngẫu nhiên được lưu hash, xoay vòng và thu hồi; cookie refresh \texttt{httpOnly}; kiểm tra role và trạng thái khóa từ database ở mỗi request được bảo vệ; Helmet; CORS theo cấu hình; giới hạn tốc độ mặc định và riêng cho đăng nhập. DTO toàn cục loại bỏ hoặc từ chối trường không được khai báo. CV được phục vụ qua API có kiểm tra quyền thay vì đưa đường dẫn lưu trữ nội bộ cho client. Cấu hình Compose gốc ghi rõ dành cho phát triển local; không dùng mặc định của cấu hình này làm cấu hình production.

Audit log ghi nhận các sự kiện như \texttt{USER\_REGISTERED}, \texttt{LOGIN\_SUCCESS}, \texttt{LOGIN\_FAILED}, \texttt{LOGIN\_BLOCKED}, \texttt{LOGOUT}, \texttt{TOKEN\_REUSE\_DETECTED}, \texttt{USER\_LOCKED} và \texttt{USER\_UNLOCKED}; các module khác bổ sung hành động nghiệp vụ như duyệt/gỡ tin, thay đổi trạng thái hồ sơ và lịch phỏng vấn. Bản ghi có thể chứa actor, đối tượng, metadata, IP và user-agent (user-agent được giới hạn 255 ký tự). Service che các khóa nhạy cảm có tên chứa password/token/secret/hash/authorization/cookie trong metadata. Nếu ghi audit thất bại, service phát log lỗi ứng dụng nhưng không làm hỏng thao tác nghiệp vụ đã thành công; do đó audit log là cơ chế truy vết hữu ích, không nên mô tả là nhật ký bất khả phủ nhận.

Quyền đọc audit log giới hạn cho ADMIN qua \texttt{@Auth(Role.ADMIN)}. API hỗ trợ lọc theo action, entity, actor và khoảng thời gian, đồng thời phân trang. Người viết báo cáo cần che email/IP/user-agent trong ảnh chụp minh chứng khi không cần thiết.
\section{Thiết kế giao diện và điều hướng}
Nam, Oanh và Thành bổ sung sơ đồ điều hướng và ảnh màn hình theo các module phụ trách; Tiến rà soát tính nhất quán với các vai trò và cơ chế Auth/RBAC. Mỗi ảnh cần ghi số thứ tự, màn hình và use case được minh họa.
\section{Tổng kết thiết kế}
Cả nhóm hoàn thiện ma trận truy vết yêu cầu -- use case -- module/API -- bảng dữ liệu -- test và xác nhận từng dòng với chủ module.

\chapter{Hiện thực, kiểm thử và đánh giá}
\section{Môi trường và cách triển khai}
Tài liệu dự án yêu cầu Node.js 22, npm, Docker/Compose và Git. Compose phát triển khởi chạy PostgreSQL 16 cùng backend/frontend; cổng cấu hình mặc định là PostgreSQL 5432 (chỉ bind localhost), backend 3000 và frontend 5173. Khi chạy ứng dụng ngoài Docker, README hướng dẫn chạy database bằng Compose, áp dụng Prisma migration và khởi động NestJS ở chế độ watch cùng Vite dev server. Các giá trị mặc định trong Compose được ghi rõ chỉ phục vụ local; không đưa chuỗi kết nối, JWT secret hoặc thông tin xác thực thật vào báo cáo.

Repository có \texttt{docker-compose.prod.yml}; nội dung báo cáo về production cần được đối chiếu riêng với cấu hình và môi trường triển khai thực tế. Việc tồn tại tệp cấu hình không phải bằng chứng rằng ứng dụng đã được triển khai hoặc vận hành production.

\begin{figure}[H]
  \centering
  \fbox{\parbox[c][4cm][c]{0.88\textwidth}{\centering
    \textbf{Hình 4.1 -- Minh chứng khởi chạy môi trường}\\[0.4cm]
    Chèn ảnh/log Docker Compose local hoặc ứng dụng đang chạy; loại bỏ biến môi trường, secret và thông tin máy cá nhân.}}
  \caption{Môi trường phát triển được nhóm sử dụng.}
  \label{fig:local-environment}
\end{figure}
\section{Hiện thực hệ thống}
\subsection{Cấu trúc mã nguồn và phân chia module}
Mã nguồn được chia thành \texttt{backend/}, \texttt{frontend/}, \texttt{docs/} và \texttt{reports/}. Backend NestJS tổ chức theo module; phần Tiến phụ trách nằm chủ yếu trong \texttt{backend/src/auth/}, \texttt{backend/src/audit/}, cấu hình chung ở \texttt{backend/src/common/}, \texttt{backend/src/config/} và điểm khởi động \texttt{backend/src/main.ts}. Lược đồ/migration nằm trong \texttt{backend/prisma/}. Frontend chứa phần xác thực và các route theo vai trò; cấu trúc cụ thể cần minh họa bằng cây thư mục đúng với phiên bản nộp.

\begin{figure}[H]
  \centering
  \fbox{\parbox[c][3.5cm][c]{0.88\textwidth}{\centering
    \textbf{Hình 4.2 -- Cấu trúc mã nguồn}\\[0.4cm]
    Chèn cây thư mục frontend/backend đã lấy từ repository tại commit nộp báo cáo.}}
  \caption{Tổ chức mã nguồn theo frontend, backend và tài liệu.}
  \label{fig:source-tree}
\end{figure}
\subsection{Hiện thực Backend}
Phần Auth gồm controller cho đăng ký/đăng nhập/refresh/logout/thông tin tài khoản; service xử lý nghiệp vụ và service refresh token thao tác với PostgreSQL qua Prisma. DTO được kiểm tra bởi \texttt{ValidationPipe}. Access token được ký bằng NestJS JWT; refresh token được phát sinh ngẫu nhiên, chỉ lưu SHA-256 hash và được xoay trong transaction. Guard và decorator Auth được tái sử dụng ở các module khác. Module Audit cung cấp service ghi sự kiện và endpoint quản trị có phân trang/lọc. Phần cấu hình chung gồm kiểm tra biến môi trường, giới hạn request, Helmet/CORS, định dạng response và lỗi.
\subsection{Hiện thực Frontend}
Frontend cung cấp các route theo vai trò. Phía Auth duy trì trạng thái loading/authenticated/unauthenticated và giao tiếp với endpoint xác thực; refresh token được gửi bằng cookie, còn access token dùng cho request được bảo vệ. Cách hiển thị route và chức năng được cấp không thay thế việc xác minh quyền ở backend. Chèn ảnh giao diện thực tế sau khi nhóm khởi chạy đúng phiên bản dùng để demo.
\subsection{Một số luồng nghiệp vụ từ giao diện tới dữ liệu}
Ở luồng đăng nhập, người dùng gửi email/mật khẩu tới \texttt{POST /api/auth/login}; backend tìm User, kiểm tra mật khẩu và trạng thái khóa, tạo token, ghi sự kiện audit; controller đưa refresh token vào cookie và trả access token cùng thông tin người dùng. Khi gọi endpoint cần đăng nhập, client gửi access token dạng Bearer; guard xác minh token và đọc lại User từ database. Khi access token hết hạn, client gọi endpoint refresh với cookie; backend xoay refresh token, đặt cookie mới và trả access token mới. Khi đăng xuất, backend thu hồi refresh token tương ứng và xóa cookie. Các bước này có thể được minh chứng bằng sơ đồ tuần tự Hình 3.2 và ảnh kiểm thử API Hình 3.3.
\section{Kế hoạch và kết quả kiểm thử}
\subsection{Chiến lược kiểm thử}
Repository khai báo Jest cho unit test backend, Supertest cho e2e, Vitest và Testing Library cho frontend. Workflow CI chạy backend lint/unit test/build, backend e2e với PostgreSQL service và frontend lint/test/build. Bảng dưới đây mô tả các hành vi có test trong mã nguồn; trạng thái đạt/chưa đạt phải được điền từ lần chạy thực tế trên commit nộp.
\subsection{Ca kiểm thử theo yêu cầu và quy tắc nghiệp vụ}
\begin{longtable}{p{0.08\textwidth} p{0.37\textwidth} p{0.25\textwidth} p{0.20\textwidth}}
  \toprule
  \textbf{Mã} & \textbf{Trường hợp kiểm thử} & \textbf{Kết quả mong đợi} & \textbf{Bằng chứng trong mã}\\
  \midrule
  AUTH-01 & Đăng nhập với email không tồn tại hoặc mật khẩu sai. & Từ chối đăng nhập; ghi nhận LOGIN\_FAILED theo nhánh thực thi. & \texttt{auth.service.spec.ts}\\
  AUTH-02 & Đăng nhập khi tài khoản bị khóa. & Từ chối và không cấp token. & \texttt{auth.service.spec.ts}\\
  AUTH-03 & Refresh token không tồn tại/hết hạn hoặc thiếu cookie. & Từ chối refresh. & \texttt{auth.service.spec.ts}\\
  AUTH-04 & Dùng lại refresh token đã thu hồi hoặc hai request refresh cạnh tranh. & Từ chối request không hợp lệ; thu hồi family khi phát hiện reuse theo logic hiện hành. & \texttt{auth.service.spec.ts}\\
  AUTH-05 & Token hợp lệ nhưng User bị khóa/xóa hoặc role trong DB khác token. & Từ chối tài khoản khóa/không tồn tại; danh tính request lấy role mới nhất từ DB. & \texttt{jwt-auth.guard.spec.ts}\\
  AUTH-06 & Xoay token trong lúc User đã bị khóa. & Không tạo refresh token mới; trả trạng thái LOCKED từ service. & \texttt{refresh-tokens.service.spec.ts}\\
  AUD-01 & Ghi audit lấy actor, IP và user-agent từ request context. & Lưu thông tin context; metadata nhạy cảm được che. & \texttt{audit.service.spec.ts}\\
  AUD-02 & Truy vấn audit với khoảng thời gian không hợp lệ hoặc filter/phân trang. & Từ chối khoảng thời gian sai; trả dữ liệu phân trang theo truy vấn. & \texttt{audit.service.spec.ts}\\
  \bottomrule
\end{longtable}

Các trường hợp trên được đọc từ test source, không khẳng định lần chạy hiện tại đã thành công. Trước khi nộp, điền phiên bản/commit, lệnh chạy, số test pass/fail và lưu ảnh/log thực tế.

\begin{figure}[H]
  \centering
  \fbox{\parbox[c][4cm][c]{0.88\textwidth}{\centering
    \textbf{Hình 4.3 -- Minh chứng kiểm thử}\\[0.4cm]
    Chèn ảnh terminal/CI cho unit test Auth, Audit và kết quả e2e liên quan; phải thấy commit hoặc thời điểm chạy, không để lộ secret.}}
  \caption{Kết quả kiểm thử có thể truy xuất theo phiên bản mã nguồn.}
  \label{fig:test-evidence}
\end{figure}
\subsection{Kết quả lint, build và test}
\begin{longtable}{p{0.25\textwidth} p{0.36\textwidth} p{0.27\textwidth}}
  \toprule
  \textbf{Thành phần} & \textbf{Lệnh trong CI} & \textbf{Kết quả lần chạy nộp bài}\\
  \midrule
  Backend lint & \texttt{npm run lint} & [Điền theo log CI]\\
  Backend unit test & \texttt{npm test} & [Điền số test đạt/thất bại]\\
  Backend build & \texttt{npm run build} & [Điền theo log CI]\\
  Backend e2e & \texttt{npm run test:e2e} & [Điền theo log CI và PostgreSQL test service]\\
  Frontend lint/test/build & \texttt{npm run lint}, \texttt{npm test}, \texttt{npm run build} & [Điền theo log CI]\\
  \bottomrule
\end{longtable}
\subsection{Đánh giá hiệu năng (nếu có đo)}
Không điền số liệu hiệu năng nếu nhóm chưa thiết kế phép đo và chưa chạy thực tế. Nếu có đo, cần ghi cấu hình máy, dữ liệu, cách tạo tải, số lần lặp, thống kê sử dụng và giới hạn của kết quả.
\section{Đánh giá theo yêu cầu}
Đối chiếu UC01--04/FR-01--05/BR-06 và UC25/FR-35 với endpoint, test, migration và bằng chứng chạy. Đánh dấu từng mục hoàn thành, một phần hoặc chưa triển khai theo kiểm tra ở commit cuối; không lấy kế hoạch ban đầu hoặc tài liệu bàn giao lịch sử làm bằng chứng thay cho code.
\section{Tổng kết chương}
[Cả nhóm ghi tóm tắt kết quả kiểm thử có log và các giới hạn phát hiện.]

\chapter{Kết luận và hướng phát triển}
\section{Kết quả đạt được}
[Tóm tắt sản phẩm, thiết kế và kiểm thử đã xác nhận.]
\section{Hạn chế}
[Các chức năng chưa triển khai và giới hạn đã biết.]
\section{Hướng phát triển}
[Đề xuất, mức ưu tiên và giá trị kỳ vọng.]
\section{Kết luận}

\begin{thebibliography}{99}
\addcontentsline{toc}{chapter}{Tài liệu tham khảo}
\bibitem{nestjs}
NestJS, ``NestJS Documentation,'' \url{https://docs.nestjs.com/}.
\bibitem{react}
React, ``React Documentation,'' \url{https://react.dev/}.
\bibitem{postgresql}
PostgreSQL Global Development Group, ``PostgreSQL Documentation,''
\url{https://www.postgresql.org/docs/}.
\bibitem{prisma}
Prisma, ``Prisma ORM Documentation,'' \url{https://www.prisma.io/docs/}.
\bibitem{projectdocs}
Nhóm Recruitment Management System, \emph{README.md}, \emph{docs/Usecase \& FR.md},
\emph{docs/Phân chia công việc.md}, \emph{docs/Tech Stack.md} và mã nguồn dự án.
[Ghi ngày truy cập bản repository dùng để hoàn thiện báo cáo.]
\end{thebibliography}

\appendix
\chapter{Bảng phân công chi tiết}

Bảng sau phản ánh phân chia module trong tài liệu \emph{Phân chia công việc.md} và README. Bảng mô tả phạm vi chịu trách nhiệm, không khẳng định mỗi dòng là đóng góp độc lập hoàn toàn; các phần tích hợp cần có xác nhận chéo giữa chủ module.

\begin{longtable}{p{0.10\textwidth} p{0.18\textwidth} p{0.37\textwidth} p{0.23\textwidth}}
  \toprule
  \textbf{STT} & \textbf{Thành viên} & \textbf{Công việc theo phân công} & \textbf{Phạm vi báo cáo}\\
  \midrule
  1 & Tiến & Auth, RBAC, hạ tầng nền tảng và audit log; hỗ trợ tích hợp và kiểm tra phân quyền chéo. & UC01--04, UC25; FR-01--05, FR-35; BR-01, BR-06.\\
  2 & Nam & Company, Jobs, Search, Admin; phối hợp phần tin cậy, takedown và quản lý công ty trong UC29. & UC05, UC06, UC13--15, UC21--23, phần UC29; FR-17--24, FR-31--33, FR-38.\\
  3 & Oanh & Candidate, CV, Applications; tiếp nhận báo cáo và phối hợp xử lý báo cáo trong UC29. & UC07--11, UC16--18, UC28, phần UC29; FR-08--13, FR-25--27, FR-36--37.\\
  4 & Thành & Interviews, Email, Notification và Dashboard. & UC12, UC19, UC20, UC24, UC26--27; FR-14--15, FR-28--30, FR-34.\\
  \bottomrule
\end{longtable}

\section*{Chi tiết phần Tiến}
\addcontentsline{toc}{section}{Chi tiết phần Tiến}
Phần Tiến trong báo cáo tập trung vào các nội dung sau:
\begin{enumerate}
  \item \textbf{Auth (UC01--04):} đăng ký/đăng nhập/đăng xuất/làm mới phiên; băm mật khẩu, access/refresh token, cookie và thu hồi phiên.
  \item \textbf{RBAC:} guard xác thực JWT, guard kiểm tra role và decorator dùng chung; giải thích kiểm tra trạng thái tài khoản từ PostgreSQL.
  \item \textbf{Hạ tầng ứng dụng:} cấu hình môi trường, module NestJS nền tảng, validation toàn cục, định dạng response/lỗi, Helmet/CORS, rate limit, Swagger và cách chạy local.
  \item \textbf{Audit log (UC25):} lược đồ và service ghi nhật ký, ngữ cảnh request, che metadata nhạy cảm, endpoint Admin đọc log và giới hạn của cơ chế.
  \item \textbf{Bằng chứng:} sơ đồ kiến trúc/xác thực, test source, log CI và ảnh chạy ứng dụng đã loại bỏ secret. Kết quả pass/fail chỉ điền sau khi chạy ở commit nộp.
\end{enumerate}

\chapter{Danh mục Use Case và yêu cầu theo thành viên}

\begin{longtable}{p{0.16\textwidth} p{0.55\textwidth} p{0.17\textwidth}}
  \toprule
  \textbf{Thành viên} & \textbf{Use case theo tài liệu dự án} & \textbf{FR liên quan}\\
  \midrule
  Tiến & UC01--04 (Auth), UC25 (Audit log). & FR-01--05, FR-35.\\
  Nam & UC05--06 (Search/Job detail), UC13--15 (Company/Jobs), UC21--23 (Admin), phần Jobs/Admin UC29. & FR-17--24, FR-31--33, FR-38.\\
  Oanh & UC07--11 (Candidate/CV/Application), UC16--18 (Recruiter xử lý ứng viên), UC28 và phần báo cáo UC29. & FR-08--13, FR-25--27, FR-36--37.\\
  Thành & UC12, UC19--20, UC24, UC26--27 (Notification, Interview, Dashboard). & FR-14--15, FR-28--30, FR-34.\\
  \bottomrule
\end{longtable}

UC28--29 được bổ sung sau bảng phân công MVP ban đầu: Nam phụ trách phần Company/Jobs/Admin (trạng thái tin, tin cậy và thao tác Admin); Oanh phụ trách phần tiếp nhận báo cáo và các luồng báo cáo do Candidate/Admin. Hai thành viên cần cùng rà soát UC29 và FR-37--38 ở phần giao nhau. README ghi một số use case mở rộng đã triển khai nhưng bảng phân công ban đầu ghi một số mục là mở rộng; trạng thái hoàn thành cuối cùng phải được nhóm đối chiếu code và cập nhật tại Chương 4.

\chapter{API và dữ liệu Auth/Audit}

\section*{API Auth/Audit}
\addcontentsline{toc}{section}{API Auth/Audit}
\begin{longtable}{p{0.11\textwidth} p{0.34\textwidth} p{0.19\textwidth} p{0.25\textwidth}}
  \toprule
  \textbf{Method} & \textbf{Path} & \textbf{Bảo vệ} & \textbf{Mô tả}\\
  \midrule
  POST & \texttt{/api/auth/register} & Công khai & Đăng ký; vai trò được phép là Candidate/Recruiter.\\
  POST & \texttt{/api/auth/login} & Công khai, giới hạn 5 lần/phút/IP & Xác thực thông tin; trả access token và đặt refresh cookie.\\
  POST & \texttt{/api/auth/refresh} & Refresh cookie & Xoay refresh token, trả access token mới.\\
  POST & \texttt{/api/auth/logout} & Refresh cookie nếu có & Thu hồi token tương ứng và xóa cookie.\\
  GET & \texttt{/api/auth/me} & Access token & Trả thông tin tài khoản hiện tại.\\
  GET & \texttt{/api/admin/audit-logs} & ADMIN & Tìm kiếm nhật ký có lọc và phân trang.\\
  \bottomrule
\end{longtable}

\section*{Các trường lưu trữ nền tảng}
\addcontentsline{toc}{section}{Các trường lưu trữ nền tảng}
\begin{longtable}{p{0.22\textwidth} p{0.68\textwidth}}
  \toprule
  \textbf{Model} & \textbf{Trường/đặc tính đọc từ Prisma schema}\\
  \midrule
  User & \texttt{id}, \texttt{email} (unique), \texttt{passwordHash}, \texttt{fullName}, \texttt{role}, \texttt{isLocked}, \texttt{createdAt}, \texttt{updatedAt}.\\
  RefreshToken & \texttt{id}, \texttt{userId}, \texttt{familyId}, \texttt{tokenHash} (unique), \texttt{expiresAt}, \texttt{revokedAt}, \texttt{createdAt}.\\
  AuditLog & \texttt{id}, \texttt{actorId}, \texttt{action}, \texttt{entityType}, \texttt{entityId}, \texttt{metadata}, \texttt{ip}, \texttt{userAgent}, \texttt{createdAt}.\\
  \bottomrule
\end{longtable}

\chapter{Bộ kiểm thử và minh chứng}

Các test source dưới đây hiện diện trong repository. Bảng không thay thế kết quả chạy; nhóm cần ghi commit, thời điểm, môi trường và kết quả thực tế trước khi nộp.

\begin{longtable}{p{0.30\textwidth} p{0.44\textwidth} p{0.16\textwidth}}
  \toprule
  \textbf{Tệp test} & \textbf{Phạm vi quan sát được trong test} & \textbf{Run}\\
  \midrule
  \texttt{backend/src/auth/auth.service.spec.ts} & Đăng ký mặc định Candidate; đăng nhập sai/khóa/thành công; audit; refresh thiếu, không hợp lệ, hết hạn, reuse, race và logout. & [Điền]\\
  \texttt{backend/src/auth/refresh-tokens.service.spec.ts} & Xoay token trong transaction; trạng thái khóa và token đã bị request khác thu hồi. & [Điền]\\
  \texttt{backend/src/auth/guards/jwt-auth.guard.spec.ts} & Thiếu/sai Bearer token, user không tồn tại/bị khóa, role cập nhật từ DB. & [Điền]\\
  \texttt{backend/src/auth/guards/roles.guard.spec.ts} & Kiểm tra role theo metadata guard. & [Điền]\\
  \texttt{backend/src/audit/audit.service.spec.ts} & Request context, che metadata, lỗi ghi, validate khoảng thời gian và phân trang. & [Điền]\\
  \texttt{backend/src/admin/admin.service.spec.ts} & Thao tác Admin, bao gồm khóa/mở khóa và nghiệp vụ được mô tả trong test hiện có. & [Điền]\\
  \bottomrule
\end{longtable}

\begin{figure}[H]
  \centering
  \fbox{\parbox[c][4.2cm][c]{0.88\textwidth}{\centering
    \textbf{Hình D.1 -- Ảnh kết quả test}\\[0.4cm]
    Để trống vị trí này để chèn ảnh/log Jest hoặc GitHub Actions của commit nộp báo cáo; ghi rõ workflow/job và thời điểm chạy.}}
  \caption{Minh chứng kết quả chạy test Auth/Audit.}
  \label{fig:appendix-tests}
\end{figure}

\chapter{Cấu hình chạy và quy trình CI}

\section*{Chạy local theo README}
\addcontentsline{toc}{section}{Chạy local theo README}
Các lệnh dưới đây là quy trình phát triển được ghi trong README. Tạo file môi trường từ ví dụ và tự cấu hình giá trị local; không đưa nội dung \texttt{.env} vào báo cáo.
\begin{verbatim}
docker compose up --build
\end{verbatim}

Để chạy backend/frontend ngoài Docker, README hướng dẫn khởi động database bằng \texttt{docker compose up -d db}; trong \texttt{backend/} chạy \texttt{npm ci}, \texttt{npx prisma migrate dev}, \texttt{npm run start:dev}; trong \texttt{frontend/} chạy \texttt{npm ci}, \texttt{npm run dev}. Địa chỉ mặc định trong README là frontend \texttt{http://localhost:5173}, API \texttt{http://localhost:3000}, Swagger \texttt{http://localhost:3000/api/docs}, health check \texttt{http://localhost:3000/health}.

\section*{Các bước CI được khai báo}
\addcontentsline{toc}{section}{Các bước CI được khai báo}
Workflow \texttt{.github/workflows/ci.yml} khai báo:
\begin{itemize}
  \item Backend: cài Node.js 22 và dependencies, sinh Prisma Client, lint, unit test, build.
  \item Backend e2e: dùng PostgreSQL service, migrate database, chạy \texttt{npm run test:e2e}.
  \item Frontend: cài dependencies, lint, test và build.
\end{itemize}
Đây là mô tả workflow trong repository; trạng thái thành công của một lần chạy cần được minh chứng bằng ảnh hoặc log CI cụ thể.

\begin{figure}[H]
  \centering
  \fbox{\parbox[c][4.2cm][c]{0.88\textwidth}{\centering
    \textbf{Hình E.1 -- Ảnh workflow CI}\\[0.4cm]
    Để trống vị trí này để chèn ảnh workflow run tương ứng với commit được nộp; không chèn ảnh của một commit khác như bằng chứng hiện tại.}}
  \caption{Minh chứng workflow CI trên repository.}
  \label{fig:appendix-ci}
\end{figure}

\chapter{Hình và bảng cần bổ sung}

Các khung được đánh số theo thứ tự xuất hiện tự động trong tài liệu. Thay khung bằng nội dung thật, cập nhật caption/label, bảo đảm không để lộ dữ liệu cá nhân, token, secret hoặc cấu hình nhạy cảm.

\begin{figure}[H]
  \centering
  \fbox{\parbox[c][5cm][c]{0.88\textwidth}{\centering
    \textbf{Hình F.1 -- Ảnh giao diện Auth}\\[0.4cm]
    Chèn ảnh đăng nhập/đăng ký đang chạy; dùng dữ liệu demo, không hiển thị mật khẩu hoặc cookie.}}
  \caption{Giao diện xác thực của ứng dụng.}
  \label{fig:appendix-auth-ui}
\end{figure}

\begin{figure}[H]
  \centering
  \fbox{\parbox[c][5cm][c]{0.88\textwidth}{\centering
    \textbf{Hình F.2 -- Ảnh giao diện Audit Log}\\[0.4cm]
    Chèn ảnh màn hình Admin xem nhật ký và bộ lọc; che email/IP/user-agent nếu không cần cho minh chứng.}}
  \caption{Giao diện nhật ký hoạt động dành cho Admin.}
  \label{fig:appendix-audit-ui}
\end{figure}

\begin{table}[H]
  \centering
  \fbox{\parbox[c][2cm][c]{0.88\textwidth}{\centering
    \textbf{Bảng F.1 -- Bảng kết quả kiểm thử}\\[0.2cm]
    Thay bằng bảng kết quả thực tế, kèm lệnh chạy và commit.}}
  \caption{Tổng hợp kiểm thử theo kết quả chạy tại commit nộp.}
  \label{tab:appendix-test-results}
\end{table}

\end{document}
```

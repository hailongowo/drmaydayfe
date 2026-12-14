# Kết nối và tích hợp API

## Tra cứu API

Mở [Swagger UI của backend](http://160.191.46.107:8090/swagger-ui/index.html#/) và tìm theo method/path của mã A trong [bảng endpoint](#endpoint). Đối chiếu tham số, schema request/response và mã trạng thái với [hợp đồng API chính thức](../../backend/API_SPECIFICATION.md). Nếu có sai khác, ghi rõ mã A và điểm lệch, khóa phần phụ thuộc cho đến khi xác minh. Giữ nguyên phạm vi và [quyền mobile](../frontend-specification/permission-matrix.md).

Liên kết Swagger UI dùng HTTP. Chỉ dùng để tra cứu, không nhập thông tin đăng nhập, token hoặc dữ liệu bệnh nhân.

## A54 · Nguồn câu hỏi

T dùng A54 APP_GD1_V1 khi đủ bốn khóa duy nhất, nhãn, mô tả, cảnh báo và số khớp đích đã duyệt. A56 dùng chính phiên bản này. Không so nguyên văn A54 với DOCX. Bước 0 dự phòng chỉ dùng cục bộ. Khi tải lại, không thay nội dung dưới cảnh báo hoặc trong lúc ghi. Nếu gói đổi, không chuyển đáp án cũ sang gói mới. Phiên bản mới hoặc số khác cần xác minh trước khi hỗ trợ.

## G03 · Giới hạn A56

[API_SPECIFICATION](../../backend/API_SPECIFICATION.md#triage_submit_red_alert) nêu đầu ra 201 nhưng ví dụ tạo ghi 1001, trùng mã lỗi. RedFlagScreeningController, BaseResponse và Java QA trả 201/1000 khi tạo, 200/1000 khi cập nhật. RedFlagScreeningServiceImpl ghi lại cả câu trả lời, quyết định gọi và thời gian. UUID chưa gắn có thể được cập nhật ẩn danh. Phản hồi đến sau ghi và không chứng minh chủ trước ghi.

- F03 chỉ tạo với UUID mới, đúng 201/1000, screening_id nguyên dương an toàn, UUID, phiên bản, chưa có chủ, bốn boolean, nguy cơ, hướng đi và dữ liệu gọi nhất quán với gói duyệt. A53/A57 nhận 200/1000 theo contract riêng, so cả UUID và screening_id, A53 so patient_id của N, A57 chỉ trên lượt nguy cơ chưa gắn.
- Không có nhánh cập nhật A56 được phép. Không gọi POST để kiểm tra, không tự phát lại ghi. HTTP 200, xung đột hoặc dữ liệu mâu thuẫn khóa chuyển tiếp và giữ cảnh báo. Timeout hoặc mất mạng giữ chưa xác minh. Dấu hiệu nguy cơ mở trợ giúp ngay và vô hiệu kết quả âm tính đang chờ. Đổi phiên hoặc chủ loại bỏ lượt cũ.
- [Điều kiện P51](task-dependencies.md) chỉ dùng nền tích hợp đã kiểm, không mở thêm quyền hay endpoint.

## Môi trường

[Spring Boot 4.2.0](../../backend/pom.xml) biên dịch release 25. [Maven wrapper](../../backend/.mvn/wrapper/maven-wrapper.properties) 3.9.16. [Cấu hình](../../backend/src/main/resources/application.yml) dùng ddl-auto none. README chỉ giới thiệu. Các lệnh dưới dành cho P23, chạy từ backend sau khi cấu hình biến riêng theo [.env.example](../../backend/.env.example). Không commit secret, không dùng khóa mặc định với dữ liệu thật.

```powershell
java -version
.\mvnw.cmd -v
docker compose config --services
docker compose up -d postgres redis
docker compose ps
.\mvnw.cmd spring-boot:run
```

Ưu tiên JDK 25 trên host, JAVA_HOME trỏ JDK, Postgres 16 ở localhost:5433 và Redis 7 ở localhost:6379. [Compose](../../backend/docker-compose.yml) mount sql/init.sql khi volume trống. Nếu schema cũ nhờ chủ DB kiểm tra, không reset volume. Đặt DB_URL, DB_USER, DB_PASSWORD, REDIS_HOST, REDIS_PORT, JWT_SECRET tương ứng trong môi trường tiến trình, Maven không tự nạp .env của Compose. SERVER_PORT mặc định 8080. Local storage mặc định khi chạy JVM, đặt STORAGE_PUBLIC_BASE_URL thành origin mà thiết bị truy cập nếu host qua proxy. SMS cần SPEEDSMS_API_TOKEN và cấu hình sender phía server.

Hoặc dùng docker compose up -d --build với Dockerfile Java 25, không chạy JVM host đồng thời. app dùng postgres:5432, redis:6379, MinIO nội bộ và port 8080 trong container, APP_HOST_PORT ngoài host. Đặt MINIO_PUBLIC_ENDPOINT và MINIO_PUBLIC_URL_PREFIX đúng host, port và bucket nhìn từ máy thử trước khi ký. localhost:9000 trên điện thoại sai. Kiểm biến thực sự được chuyển vào container, nhất là SMS. Không mở DB, Redis hoặc console ra LAN. Không sửa nguồn backend.

|Đích|EXPO_PUBLIC_API_BASE_URL là origin, không chứa /api/v1|
|---|---|
|Máy host và iOS Simulator trên cùng Mac|http://127.0.0.1:8080 nếu runtime cho phép. Simulator cần macOS, nếu API trên Windows dùng LAN|
|Android Emulator chuẩn|http://10.0.2.2:8080 tới host phát triển|
|Điện thoại thật|Ví dụ http://192.168.1.20:8080 với IP LAN thực từ ipconfig. Không dùng localhost|
|Staging và production|Hai HTTPS origin riêng do vận hành cung cấp, xác thực chứng thư, không fallback dev. Expo Go chỉ thử với dữ liệu kiểm thử|

Dùng .env.local của mobile, đọc trực tiếp process.env.EXPO_PUBLIC_API_BASE_URL. Loại userinfo, query, fragment, path tùy ý, bỏ slash cuối. Thiếu biến thì báo cấu hình, không chặn T cục bộ. Khởi động lại Metro sau đổi. Ưu tiên HTTPS có chứng thư tin cậy cả API và storage. [ATS và cleartext](https://reactnative.dev/docs/network) có thể chặn HTTP, chỉ thử HTTP trên mạng dev cô lập với dữ liệu thử. Dùng reverse proxy HTTPS được phép nếu bị chặn, không tắt kiểm TLS hay sửa native Go.

Xác minh A54 bằng Invoke-RestMethod trên host rồi trình duyệt thiết bị và fetch trong Go, so HTTP, code, phiên bản và bốn khóa. Kiểm cùng Wi-Fi, quyền Local Network iOS, AP isolation/VPN, firewall private giới hạn IP máy thử cho API, Metro và storage cần thiết. Nếu chỉ bind loopback, đặt SERVER_ADDRESS=0.0.0.0 cho tiến trình dev trong LAN được phép. Kiểm cổng thực và health dịch vụ. Tunnel Metro không chuyển tiếp API hay URL ký. Không gửi log có dữ liệu bệnh nhân.

## Pipeline

Registry lưu method, path template, kiểu path/query/body, auth mode, HTTP thành công và decoder theo [spec](../../backend/API_SPECIFICATION.md). Khai báo request/response riêng theo wire snake_case, optional khác nullable. Nhận unknown, kiểm envelope rồi data và khóa cha trước mapper camelCase. Dữ liệu thiếu bắt buộc, kiểu sai, số vượt safe integer hoặc Object không mô tả thì chặn thao tác phụ thuộc. Mỗi F chỉ dùng trường trong [mapping](../frontend-specification/api-mapping.md). Ví dụ A12 trả date_of_birth năm số, A13 chỉ nhận ngày ISO đủ nhập lại. Không pad 01/01. A70 patient_id lấy person_id N hoặc patient_id dòng A71 của B.

- URL encode từng segment và query, bỏ lọc trống, giữ false và 0. Accept JSON, Content-Type JSON chỉ khi gửi JSON. A02/03/05/06/07/54/56/57 công khai không Bearer. A102 chỉ URL ký. Còn lại Authorization Bearer access_token, A04 kèm refresh_token trong body. Không chuyển token sang origin khác, cấm redirect API tại gateway. Không log header, body, query, URL ký.
- Đề xuất timeout 15 giây JSON, 60 giây media bằng AbortController, clear timer khi kết thúc. Phân loại aborted, offline/network, timeout, malformed và API với status, code chuỗi, fieldErrors, traceId nếu có. Hủy không chứng minh server chưa ghi. Khóa action ngay từ lần nhấn đầu. Không optimistic update hoặc replay bất kỳ ghi nào, kể cả PUT, refresh và logout.
- Thành công chỉ khi đúng HTTP trong bảng và code chuỗi 1000, Void có thể vắng data. List 200 [] là rỗng. A102 trả binary trực tiếp. Mã lỗi theo [bảng lỗi](../frontend-specification/frontend-specification.md). 1001/400 map field_errors, 405 lỗi tích hợp. 1002/401 đi [coordinator](frontend-architecture.md), không refresh public hoặc A05. GET bị từ chối chỉ phát lại một lần sau refresh cùng chủ, dùng version token để bỏ refresh thừa. 401 không nhận diện khóa dữ liệu. 1007 báo sai thông tin, 1008 theo luồng reset hoặc kết thúc refresh. 1003/403 thu quyền xóa con về cha, 1004/404 tải lại cha, 1005/409 đối chiếu, 1006/429 dừng gửi, 1009/413 và 1010/415 chọn lại file. 1011/503, 1012/500 và mã lạ giữ draft, không hiển thị raw message. Ghi chưa rõ thì báo chưa xác định, kiểm GET liên quan trước hành động mới.
- GET lỗi mạng cho thử tay hoặc một lần khi có bằng chứng kết nối trở lại và màn còn quan sát. Dùng AppState active, nút tải lại hoặc request thành công sau offline, không coi foreground là bằng chứng online. Không retry đệ quy. Bỏ kết quả generation cũ.

## Cache

Key là tuple môi trường, generation, user_id, person_id, role, A, path params, bộ lọc chuẩn hóa, trang. Tách public A54 theo phiên bản. Đồng nhất thứ tự khóa, không chứa token. Chia sẻ promise đang chạy, hủy khi không còn người dùng, bỏ response cũ theo sequence. Trả snapshot RAM cùng chủ khi còn quyền, revalidate khi focus, khi invalidated và sau resume. Xóa entry không dùng sau 5 phút theo đề xuất, ảnh và URL bỏ khi rời. A87 kiểm mới trước ghi và khi đổi ngày. Xóa toàn bộ khi kết thúc phiên.

|Ghi|Đọc lại hoặc loại bỏ cùng chủ và đúng cha|
|---|---|
|A13, A11|A12, A10 tương ứng và snapshot A. Bỏ bản cũ nếu chưa đối soát được|
|A75|A71 mọi bộ lọc liên quan và dòng W|
|A60, A72|A70 và A65 theo exam_id, kiểm record_id|
|A59, A125|A68 theo lượt, A124 theo hồ sơ và lượt tương ứng|
|A85, A91|A87, A86, A88. Phân biệt uas7_id và uas7_score_id|
|A94, A97, A98|A95 mọi trang của record, A96 của đơn nếu có|
|A103, A104, A99, A105|A115, A113, A101, A114 theo từng bước tương ứng|
|A53, A56, A57|Cập nhật trạng thái T trong RAM theo UUID, không tải lịch sử|

A71 gửi page từ 1, không gửi size/page_size do G22. number trả về từ 0. Dừng theo totalPages hoặc rỗng. A95 page từ 1, page_size 20, dừng trang ngắn. Khóa tải trùng, đổi lọc reset trang, bỏ bản cũ, khử trùng theo ID, lỗi trang sau giữ trước. Không phân trang giả endpoint khác.

## Media

A115 → A113 → A114 theo cha MAN, episode_id, location_id. Đối chiếu attachment_id thuộc A101 đúng record_id. Dùng nguyên file_url hợp lệ thuộc origin storage đã cho phép, không Bearer, không tự ghép A102. Nếu chữ ký hết hạn xin lại A101 một lần khi vẫn có quyền, phân biệt 403 API. Tắt cache đĩa và giải phóng ảnh khi mất quyền.

A99 FormData với file thật và record_id dương, để runtime đặt boundary. Kiểm loại ảnh được backend nhận, 0 < bytes ≤ 5 MiB. Không tự đổi định dạng. Kiểm attachment_id và record_id trước A105. Gửi ba ID liên kết dạng chuỗi và captured_at có offset theo F32. Mất phản hồi A99 đối soát A101, không đoán theo tên. A105 lỗi giữ attachment_id trong RAM cùng chủ, hiển thị lỗi từng phần, đọc A114 trước khi thử riêng A105 theo ý người dùng. Không hứa phục hồi giao dịch sau kill app. Dọn file tạm do app sở hữu, không xóa ảnh gốc.

## Endpoint

46 thao tác dùng trong kế hoạch. Link A dẫn tới DTO, lỗi và tên thao tác gốc. Thứ tự gọi cụ thể theo F.

|A|Method và path|HTTP|
|---|---|---|
|[A01](../frontend-specification/api-capability-matrix.md#a01)|`PUT /api/v1/auth/change-password`|200|
|[A02](../frontend-specification/api-capability-matrix.md#a02)|`POST /api/v1/auth/forgot-password`|200|
|[A03](../frontend-specification/api-capability-matrix.md#a03)|`POST /api/v1/auth/login`|200|
|[A04](../frontend-specification/api-capability-matrix.md#a04)|`POST /api/v1/auth/logout`|200|
|[A05](../frontend-specification/api-capability-matrix.md#a05)|`POST /api/v1/auth/refresh-token`|200|
|[A06](../frontend-specification/api-capability-matrix.md#a06)|`POST /api/v1/auth/register`|201|
|[A07](../frontend-specification/api-capability-matrix.md#a07)|`POST /api/v1/auth/reset-password`|200|
|[A08](../frontend-specification/api-capability-matrix.md#a08)|`GET /api/v1/profile/employee`|200|
|[A10](../frontend-specification/api-capability-matrix.md#a10)|`GET /api/v1/profile/patient`|200|
|[A11](../frontend-specification/api-capability-matrix.md#a11)|`PUT /api/v1/profile/patient`|200|
|[A12](../frontend-specification/api-capability-matrix.md#a12)|`GET /api/v1/profile/person`|200|
|[A13](../frontend-specification/api-capability-matrix.md#a13)|`PUT /api/v1/profile/person`|200|
|[A53](../frontend-specification/api-capability-matrix.md#a53)|`POST /api/v1/triage/red-alert/{session_id}/attach-patient`|200|
|[A54](../frontend-specification/api-capability-matrix.md#a54)|`GET /api/v1/triage/red-alert/config`|200|
|[A56](../frontend-specification/api-capability-matrix.md#a56)|`POST /api/v1/triage/red-alert`|201|
|[A57](../frontend-specification/api-capability-matrix.md#a57)|`PUT /api/v1/triage/red-alert/{session_id}/emergency-call`|200|
|[A59](../frontend-specification/api-capability-matrix.md#a59)|`POST /api/v1/vital-signs`|201|
|[A60](../frontend-specification/api-capability-matrix.md#a60)|`POST /api/v1/exams`|201|
|[A65](../frontend-specification/api-capability-matrix.md#a65)|`GET /api/v1/exams/{exam_id}`|200|
|[A68](../frontend-specification/api-capability-matrix.md#a68)|`GET /api/v1/vital-signs`|200|
|[A70](../frontend-specification/api-capability-matrix.md#a70)|`GET /api/v1/patients/{patient_id}/medical-records/history`|200|
|[A71](../frontend-specification/api-capability-matrix.md#a71)|`GET /api/v1/medical-records`|200|
|[A72](../frontend-specification/api-capability-matrix.md#a72)|`PUT /api/v1/exams/{exam_id}`|200|
|[A75](../frontend-specification/api-capability-matrix.md#a75)|`PUT /api/v1/medical-records/{id}`|200|
|[A85](../frontend-specification/api-capability-matrix.md#a85)|`POST /api/v1/uas7-scores`|201|
|[A86](../frontend-specification/api-capability-matrix.md#a86)|`GET /api/v1/uas7-cycles/{id}`|200|
|[A87](../frontend-specification/api-capability-matrix.md#a87)|`GET /api/v1/uas7-scores/eligibility`|200|
|[A88](../frontend-specification/api-capability-matrix.md#a88)|`GET /api/v1/patients/{patient_id}/uas7-cycles`|200|
|[A91](../frontend-specification/api-capability-matrix.md#a91)|`PUT /api/v1/uas7-scores/{uas7_score_id}`|200|
|[A94](../frontend-specification/api-capability-matrix.md#a94)|`POST /api/v1/prescriptions`|201|
|[A95](../frontend-specification/api-capability-matrix.md#a95)|`GET /api/v1/prescriptions`|200|
|[A96](../frontend-specification/api-capability-matrix.md#a96)|`GET /api/v1/stop-instructions`|200|
|[A97](../frontend-specification/api-capability-matrix.md#a97)|`PUT /api/v1/prescriptions/{prescription_id}`|200|
|[A98](../frontend-specification/api-capability-matrix.md#a98)|`PUT /api/v1/stop-instructions`|200|
|[A99](../frontend-specification/api-capability-matrix.md#a99)|`POST /api/v1/attachments`|201|
|[A101](../frontend-specification/api-capability-matrix.md#a101)|`GET /api/v1/attachments`|200|
|[A102](../frontend-specification/api-capability-matrix.md#a102)|`GET /api/v1/files/attachments/{file_name}`|200|
|[A103](../frontend-specification/api-capability-matrix.md#a103)|`POST /api/v1/lesion-episodes`|201|
|[A104](../frontend-specification/api-capability-matrix.md#a104)|`POST /api/v1/lesion-locations`|201|
|[A105](../frontend-specification/api-capability-matrix.md#a105)|`POST /api/v1/lesion-photos`|201|
|[A113](../frontend-specification/api-capability-matrix.md#a113)|`GET /api/v1/lesion-locations`|200|
|[A114](../frontend-specification/api-capability-matrix.md#a114)|`GET /api/v1/lesion-photos`|200|
|[A115](../frontend-specification/api-capability-matrix.md#a115)|`GET /api/v1/lesion-episodes`|200|
|[A124](../frontend-specification/api-capability-matrix.md#a124)|`GET /api/v1/medical-records/{record_id}/exams/{exam_id}/stimulation-test-session`|200|
|[A125](../frontend-specification/api-capability-matrix.md#a125)|`PUT /api/v1/medical-records/{record_id}/exams/{exam_id}/stimulation-test-session`|200|
|[A129](../frontend-specification/api-capability-matrix.md#a129)|`GET /api/v1/medicines`|200|

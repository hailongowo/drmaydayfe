# Kế hoạch F15 · Nhật ký điểm hằng ngày

**Duyệt triển khai ngày 2026-11-27**  
Codex CLI · GPT-6.2 Sol Medium · phiên `01a21bbf-bc8b-71a0-8da9-854ccdf53014` · [Prompt F15](F15-daily-scores.prompt.md).

- Duyệt QA opt-in với hồ sơ MAN `in_progress` đúng chủ, chu kỳ bảy ngày và các chuyển trạng thái đã đề xuất. Khi qua nửa đêm, giữ hồ sơ, chu kỳ và ngày gốc của nháp ở UI và payload. Chỉ cho gửi thủ công sau khi ngày gốc và cả ngữ cảnh đã được xác minh lại.
- Duyệt quyền bệnh nhân qua định danh F03 và dữ liệu hồ sơ F07. Quyền đọc của bác sĩ giới hạn theo từng hồ sơ đã xác minh phân công. Ở route lịch sử theo bệnh nhân hoặc chi tiết chu kỳ, lọc dòng và số liệu tổng hợp theo phạm vi đó. Phân biệt ID nhân viên F03, định danh của fixture phiên khám F08 và account ID khi F07 ghi nhận ca. Dùng bằng chứng phân công QA tường minh, tôn trọng phân công cập nhật của F07 khi có và giữ nguyên ý nghĩa các seed cũ.
- Duyệt lịch sử AAS có nhãn QA và kiểm hợp đồng ghi/sửa bằng fixture kỹ thuật. Trạng thái nháp UAS, kết quả UAS đã xác nhận, dữ liệu AAS tổng hợp và điểm lâm sàng F16 có nguồn riêng. Chờ phiên bản câu hỏi đã duyệt để mở form AAS.
- Đối soát theo ngày gốc và chủ đã xác minh. Khi nguồn mock khởi tạo lại sau cold start, việc chưa thấy bản ghi không xác nhận được lần ghi của tiến trình trước. Giữ trạng thái chờ nếu chưa đủ bằng chứng. Kiểm thử cả hai trạng thái, ghi số worker và lỗi test không ổn định nếu có.

**Mục tiêu.** Bệnh nhân mở **Trang chủ → Nhật ký điểm → Kiểm tra điều kiện → Chu kỳ 7 ngày → Hôm nay → Lịch sử**. Bác sĩ theo dõi mở từ **Trang chủ → Hồ sơ bệnh án → Chọn hồ sơ mạn → Nhật ký điểm** và xem dữ liệu được phân quyền. Triển khai trên Expo/React Native và TypeScript hiện có, dùng phiên F01, định danh F03 và hồ sơ F07.

## Đối chiếu API và phạm vi QA

Cả chín thao tác XLSX 75–83 đều **MISSING**. Backend có entity và `JpaRepository` cho `DailyUasLog`, `Uas7TrackingCycle` và `DailyAasLog`. Hợp đồng HTTP, DTO và quyền theo tài nguyên của F15 vẫn là đề xuất. `ErrorCode` đã có `5002`–`5004`. Các mã `5005`–`5007` và `5011`–`5014` dùng theo fixture. Đề xuất bật F15 bằng Auth mock, F07 mock và `EXPO_PUBLIC_DAILY_SCORES_QA=1` qua `featureSource['daily-scores']`. Bản remote ẩn điểm vào và adapter trả `unsupported` với 0 HTTP F15.

| Dòng · Thao tác | Method/path | Phân loại · Nguồn | Mapper |
|---|---|---|---|
| 75 · Kiểm điều kiện | `GET /api/v1/uas7-scores/eligibility` | MISSING · Mock | Boolean đủ điều kiện/đã ghi, ID hồ sơ/chu kỳ/điểm nullable, ngày thứ `1–7` hoặc `null`. |
| 76 · Ghi UAS | `POST /api/v1/uas7-scores` | MISSING · Mock, `DailyUasLog` | Hồ sơ, ngày nháp, HSS/ISS nguyên, trạng thái thuốc tùy chọn → bản ghi, ngày thứ và tổng `0–6`. |
| 77 · Lịch sử UAS | `GET /api/v1/uas7-scores/patient/{patient_id}` | MISSING · Mock, `DailyUasLog` | `from_date`, `to_date`, `cycle_id` → mảng giảm dần theo ngày. Giữ khoảng khuyết khi dựng lịch. |
| 78 · Tạo chu kỳ | `POST /api/v1/patients/{patient_id}/uas7-cycles` | MISSING · Mock, `Uas7TrackingCycle` | `ngay_bat_dau` → chu kỳ kết thúc sau sáu ngày. Chồng chu kỳ hoạt động → `409/5006`. |
| 79 · Danh sách chu kỳ | `GET /api/v1/patients/{patient_id}/uas7-cycles` | MISSING · Mock, `Uas7TrackingCycle` | Mảng chu kỳ, trạng thái và số ngày hợp lệ `0–7`. |
| 80 · Chi tiết chu kỳ | `GET /api/v1/uas7-cycles/{id}` | MISSING · Mock, chu kỳ + UAS | Chu kỳ và `logs`. `logs: []` là chu kỳ trống, `404/5005` là ID không tồn tại. |
| 81 · Đổi trạng thái chu kỳ | `PUT /api/v1/uas7-cycles/{id}` | MISSING · Mock, `Uas7TrackingCycle` | Enum `DANG_THEO_DOI`, `HOAN_THANH`, `HUY`. Chuyển sai → `5007`. |
| 82 · Tạo nhật ký AAS | `POST /api/v1/aas7-scores` | MISSING · Fixture QA, `DailyAasLog` | Ngày, hồ sơ tùy chọn, cờ có đợt và điểm thành phần → bản ghi ngày `0–12`. Trùng ngày → `409/5011`. |
| 83 · Sửa nhật ký AAS | `PUT /api/v1/aas7-scores/{id}` | MISSING · Fixture QA, `DailyAasLog` | Ánh xạ trường được sửa, giữ nguyên chủ/ngày. Khi cờ có đợt là `false`, xóa bốn điểm thành phần. |

Mapper kiểm cả HTTP và `code`, giữ ID dạng chuỗi, kiểm ngày lịch `YYYY-MM-DD`, kiểu, enum, nullable và tính nhất quán giữa chủ, hồ sơ, chu kỳ và bản ghi. SQL khóa duy nhất **bệnh nhân + ngày** riêng cho UAS và AAS, sinh tổng ngày, giới hạn điểm thành phần và buộc hồ sơ mạn cùng chủ khi có liên kết. SQL kiểm chu kỳ kết thúc đúng ngày `start + 6`. Tầng nghiệp vụ cần kiểm chồng chu kỳ, ngày ghi thuộc chu kỳ, cùng chủ và chuyển trạng thái, đồng thời bảo đảm các kiểm tra ghi chịu được tranh chấp. [Đặc tả F15](../spec/features/daily-scores.spec.md) · [SQL](../backend/sql/init.sql#L1082)

## Quyền, chu kỳ và đối soát

- **Bệnh nhân.** Lấy `accountId` từ phiên, xác minh `person_id` qua hồ sơ patient F03 rồi đối chiếu `patient_id` của F07. QA dùng tài khoản `41` → người bệnh `1041` → hồ sơ `63`. Đề xuất chỉ mở ghi khi eligibility xác nhận một hồ sơ `MAN`, `in_progress` đúng chủ. Hồ sơ đã kết thúc vẫn có thể có lịch sử đọc được. Ca thiếu hồ sơ, sai chủ, sai loại, trạng thái khác hoặc chọn hồ sơ mơ hồ đều khóa ghi.
- **Bác sĩ.** Xác minh `person_id` qua hồ sơ employee F03, tương ứng khóa nhân viên trong SQL, rồi kiểm phân công theo hồ sơ bằng fixture QA có thẩm quyền. Dùng đồ thị QA nhất quán với hồ sơ `63` và bác sĩ `42` → nhân viên `1042`, kèm bác sĩ thứ hai để thử từ chối. `assignedDoctorId` của mock nhận ca F07 là **account ID**. `ma_bac_si` trong DTO lịch sử là **ID nhân viên của phiên khám**. Quyền theo dõi hiện hành cần bằng chứng phân công riêng. `MedicalRecordServiceImpl` hiện so `patient_id` với account ID và DTO hồ sơ thật chưa trả phân công. Cần xử lý hai điểm này trước khi bật remote.
- **Mở lại và mở bằng route.** `drmayday://daily-scores` mở qua guard phiên. ID truyền từ F07 hoặc route chỉ dùng để tra cứu. Kiểm lại chủ/phân công ở repository và mock cho từng tài nguyên. Bệnh nhân đọc và ghi dữ liệu của mình theo eligibility, bác sĩ chỉ đọc dữ liệu thuộc phạm vi được giao. Admin và điều dưỡng không có điểm vào F15 mobile. Hai thao tác quản lý chu kỳ theo quyền Admin trong danh mục API chỉ được kiểm ở tầng hợp đồng QA. Khi offline, chỉ mở bản đã xác minh quyền trong cùng phiên và còn hạn. Khi có mạng, xác minh lại trước khi ghi. `401` khóa phiên, `403` hoặc `404` xác nhận mất quyền/tài nguyên loại cache tương ứng.
- **Chu kỳ và ngày.** Bắt đầu vào ngày địa phương, dựng đủ bảy ô lịch bao gồm ngày bắt đầu. Đề xuất cho chuyển từ `DANG_THEO_DOI` sang `HUY` hoặc `HOAN_THANH` khi đã hết cửa sổ ghi hay đã đủ bảy ngày hợp lệ. Chu kỳ kết thúc có thể vẫn thiếu ngày. Nháp cố định ngày `YYYY-MM-DD` theo múi giờ thiết bị tại lúc tạo, cùng hồ sơ và chu kỳ. Foreground hoặc reconnect qua nửa đêm cập nhật ô “Hôm nay” nhưng giữ nháp ở ngày cũ. Gửi lại cần thao tác chủ động và kiểm lại ngày cũ còn hợp lệ.
- **Điểm và lịch sử.** Hiển thị riêng **Chưa ghi**, **Đã ghi · 0 điểm** và **Đã ghi · có điểm**. HSS là sẩn phù, ISS là ngứa. Chặn số lẻ, chuỗi, thiếu điểm, giá trị ngoài `0–3` và ngày sai bằng “Kiểm tra điểm và ngày đã ghi.” với 0 mutation. `1 + 2 = 3` cho ngày. Chỉ hiện UAS7 `0–42` khi đủ bảy ngày phân biệt, hợp lệ trong cùng chu kỳ. Khi thiếu, hiện số ngày hợp lệ trên bảy.
- **Chống trùng.** Khóa gửi đồng thời theo người/ngày và thực thi unique tại mock. Với `409/5002`, đọc lịch sử theo **người + ngày gốc** để tìm bản hiện hành, kể cả khi trùng ở chu kỳ khác. Với timeout, `5xx` hoặc mất phản hồi sau ghi, lưu “Chưa xác nhận” rồi đọc lại theo khóa gốc. Bản khớp xác nhận lần ghi, bản khác được hiển thị như dữ liệu hiện hành. Chỉ cho thử lại thủ công khi một lượt đọc có thẩm quyền xác nhận chưa ghi và dữ liệu vẫn hợp lệ. Tạo/đổi chu kỳ đối soát bằng danh sách/chi tiết tương ứng.

## AAS và dữ liệu dành cho F16

Trong tài liệu workspace đã đối chiếu, câu hỏi AAS mang nhãn `MOI` chờ duyệt và bản dịch AAS7 vẫn là quyết định mở. Mặc định F15 chỉ đọc **lịch sử AAS fixture có nhãn QA**. Kiểm thử 82–83 bằng fixture kỹ thuật, gồm bốn điểm nguyên `0–3` khi có đợt, xóa điểm phụ khi bỏ cờ, lỗi tổ hợp và trùng ngày. Hợp đồng thiếu API đọc AAS, nên đọc lại để kiểm thử chỉ qua kho mock. Việc đối soát AAS thật cần hợp đồng đọc theo ID hoặc bệnh nhân/ngày.

F16 sau này đọc qua repository có kiểm quyền, theo hồ sơ và cửa sổ ngày hoặc chu kỳ. Dữ liệu trả gồm điểm ngày đã xác nhận, số ngày hợp lệ, ngày thiếu và trạng thái dùng thuốc nếu có. Gắn nguồn **người bệnh tự khai**. Điểm AAS ngày `0–12`, điểm AAS7 `/105` do bác sĩ nhập và đánh giá chuyên môn theo phiên là các trường riêng. F16 có thể hiển thị dữ liệu tham chiếu mà không tự ghi kết luận vào phiên khám.

## Task và dấu hiệu hoàn thành

| Thứ tự | Tệp dự kiến | Dấu hiệu hoàn thành |
|---|---|---|
| 1 · Data/DTO và fixture | `mobile/src/daily-scores/{contracts,mock,remote}.ts` | Port đủ chín thao tác. Fixture kiểm đúng đồ thị ID, quyền, chu kỳ trống/thiếu/đủ, điểm 0 và lỗi nghiệp vụ. Remote tắt. |
| 2 · Repository/cache | `daily-scores/{repository,cache}.ts`, `mobile/src/nativeSession.ts` | Mapper từ chối payload sai mà giữ bản đã xác nhận. Cache AES-256-GCM tách phiên, môi trường, nguồn, vai trò, tài khoản và tài nguyên. Làm mới sau 5 phút, giữ tối đa 24 giờ, hiện giờ tải và phân biệt cache miss với phản hồi rỗng. |
| 3 · State/logic | `daily-scores/state.ts`, `mobile/src/auth/{session,sessionStore}.ts` | Khôi phục đúng nháp và lần ghi chưa xác nhận, xử lý đổi ngày, khóa double-submit và đối soát. Logout offline vô hiệu khóa, xóa RAM/cache và loại callback phiên cũ. |
| 4 · UI/navigation | `daily-scores/DailyScoresScreen.tsx`, `mobile/src/App.tsx`, `mobile/src/medical-records/MedicalRecordsScreen.tsx` | Luồng bệnh nhân và bác sĩ đi được từ Trang chủ. Đủ Loading, Populated, Empty, Error và Offline (Cached). Route trực tiếp áp dụng cùng guard. |
| 5 · Verification | `mobile/tests/daily-scores.test.mjs`, một dòng F15 trong `CHECKPOINTS.md` sau triển khai | Chạy `npm.cmd run check` và Expo export iOS/Android cho QA và remote nếu khả dụng. Ghi riêng kết quả tự động/mock, backend và thiết bị thật. |

**Ca tự động.** Kiểm eligibility và phân quyền với hai bệnh nhân, hai bác sĩ, admin và điều dưỡng. Bao phủ payload sai kiểu, `400/401/403/404/409/500`, các mã nghiệp vụ trong bảng, cache đúng chủ, điểm `0/3/42`, ngày thiếu, chu kỳ chồng và chuyển sai. Chạy `slow`, double-submit, ghi cạnh tranh, mất mạng trước/sau gửi, đổi ngày khi ở nền, cold start offline có/không cache và callback tới sau logout.

**iPhone thật và Android thật.** Trên mỗi bản cài, chạy hai luồng Trang chủ, thử tài khoản sai quyền và deep link. Xoay hoặc đưa app về nền khi đang lưu chậm, thử qua nửa đêm rồi nối mạng, kill/mở lại khi offline, logout offline rồi thử Back, thông báo cũ và đổi tài khoản. Ghi OS, build, vai trò, nguồn, mạng, kết quả thực tế và bằng chứng đã khử danh tính. Đối chiếu các tiêu chí đăng nhập, lỗi đăng nhập, logout và cache của dự án. Ca thông báo cũ kiểm guard của F15, còn giao nhận FCM/APNs thật thuộc F21.

## Điều kiện nghiệm thu

Dùng checkpoint **Chờ kiểm thử** khi triển khai QA đã qua kiểm tra khả dụng và còn chờ nghiệm thu điện thoại thật. Nghiệm thu AAS cần bộ câu hỏi được duyệt và định phiên bản. Nghiệm thu remote cần API và kiểm quyền theo tài nguyên trên backend.

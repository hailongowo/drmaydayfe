# Kiểm thử và bằng chứng

Chỉ dẫn tương lai từ mobile. P12 tạo scripts lint = expo lint, typecheck = tsc --noEmit, test = jest với preset jest-expo, test:integration chạy bộ integration riêng có opt-in, loại khỏi test mặc định. Mỗi task thêm ca sát thay đổi. Không dùng passWithNoTests.

## Q · Kiểm tra máy phát triển

```powershell
npm run lint
npm run typecheck
npm run format:check
npm test -- --runInBand
npx expo install --check
git diff --check
```

Kiểm từng exit code. Khi đổi package chạy thêm npm ls và Expo Doctor theo [stack](technology-stack.md). Từ P23 chạy npm run test:integration -- --runInBand cho slice dùng API, dùng cấu hình test riêng, khóa ghi khi origin chưa thuộc môi trường thử nghiệm. Tài khoản thử cấp ngoài repo và ngoài EXPO_PUBLIC. Không in request. Không chạm production.

## Kiểm soát P51

[Biên bản 14/12](../../mobile/README.md#đối-chiếu-g03-và-p51) áp dụng cho bước bắt đầu. Mỗi ô sau cần bằng chứng riêng.

- [x] Bắt đầu · P42 theo ngoại lệ đã duyệt. Registry A12/A13 khớp method, path, Bearer. Test form, guard N/B, refresh đồng thời, logout, invalidation và không phát lại ghi đạt.
- [x] Bắt đầu · Q, Java QA N/B, A56 mới và trùng UUID, A53 đúng chủ, sai chủ, 401, hộp thoại G04, A54 → A56 âm tính → L và khóa gửi khi mất kết nối API trên Go Android. Chỉ thử trùng UUID trên bản ghi QA riêng. Kiểm mâu thuẫn, mạng, timeout, thay phiên và cảnh báo khi pending bằng Jest.
- [ ] Nghiệm thu P43 · G04 được duyệt, M01 hai nền tảng, số thử an toàn, toàn bộ AC T/L và gắn N, B bỏ qua A53.
- [ ] Nghiệm thu P51 · P43 đạt, A12 → A13 → A12 qua N và B đúng chủ, timeout không lặp PUT, Q và G đủ AC trên cả hai nền tảng. Sau đó mới mở Phase 6.
- [ ] Phát hành · P71 đủ 13 đầu cuối, P72 đủ AC thiết bị, cả hai duy trì G04, M01 và các điều kiện [kế hoạch](implementation-plan.md).

## G · Runtime

```powershell
npx expo start --go --lan
```

Quét QR ở hai máy, chọn backend thử thật, kiểm A54 trước login. Fixture chỉ trong Jest, không có chuyển chế độ mock ở runtime. Khi chạy P23 trước UI, dùng màn T hiện có để xác nhận trạng thái tải cấu hình qua hook, không hiện payload thô. Ghi lệch nếu môi trường thiếu. So bằng chứng từng [AC màn](../frontend-specification/screen-inventory.md) và [M01–09](../frontend-specification/mobile-requirements.md).

|Tầng|Thao tác và kết quả cần chứng minh|
|---|---|
|Unit host|Kiểm mapper snake_case, số/phẩy, null khác 0, date-only, offset qua nửa đêm, UUID, ID quá lớn, reducer loại trừ, field ẩn, token TTL bằng clock giả|
|Component host|RNTL truy vấn theo role/label, nhấn và nhập như người dùng, await hành động. Kiểm khóa gửi đôi, focus ô đầu, sheet dirty, thêm dòng, retry riêng, trạng thái loading/empty/error/partial và thông báo thành công|
|Contract host|Đọc registry đối chiếu method, path, auth, HTTP với [bảng](api-integration-architecture.md#endpoint). Với từng A có fixture biên, thiếu data, sai type, sai owner, Void, list, binary nếu áp dụng. Kiểm serialization JSON và FormData theo F, không snapshot token|
|Tích hợp|Java 25 và DB thử biệt lập. Xác nhận JSON lồng A03/05/70, A71 trang 1–2, 201/200, header và lỗi thực. Ghi trên dữ liệu có quyền, GET chứng minh kết quả. Không xóa hồ sơ qua API ngoài scope. So SMS và URL ký trên máy thật|
|Auth và quyền|Bảng test từng F với K/N/B, inactive, role lạ, sai cha, CAP/MAN, không phụ trách. Phân biệt 401/403/1007. Hai GET cùng 401 chỉ một A05. Logout trong refresh, đổi chủ khi tải ảnh và đổi role đều không tái xuất dữ liệu|
|Navigation|Render layout có provider thật trong test. Thử T âm, nguy cơ, lối nhân viên N, URL ngoài, tab reselect, Back trên F, sheet bẩn, replace X, đổi record và hết phiên. Kiểm stack và request bị ngăn|
|Mạng|Mất kết nối trước/sau ghi, timeout, DNS, JSON lỗi, 409, 429, 5xx, stale page, URL hết hạn. Không lặp ghi, không biến lỗi thành rỗng. Thử A99 xong nhưng A105 thất bại|
|Lifecycle|Nền khi hết hạn, quay từ camera/dialer, kill/mở lại, xoay lúc nhập, đổi ngày lúc E, hỏng kho và logout offline. Đa nhiệm không lộ dữ liệu, resume kiểm phiên trước render|
|Hiệu năng và riêng tư|Cuộn nhiều trang D/Q/G, đếm request theo key, xem hai ảnh rồi thoát lặp lại. Kiểm không load tất cả, không tăng số ảnh giữ lại qua mỗi lần. So bộ nhớ và thời gian với cùng máy trước/sau, M01 mục tiêu 30 giây. Rà log, params, file và cache không có secrets hoặc hồ sơ rõ|

## Bộ ca thiết bị

- Android Emulator theo ngoại lệ trong kế hoạch và iPhone thật mỗi máy chạy M01–07. Dùng số thử đã phê duyệt, dừng ở trình gọi. Không thực hiện cuộc gọi cấp cứu. M02 bao gồm thiếu cả hai ô, sai password, role lạ. M03 có bản lưu, không bản lưu, hết hạn. M04 thử mất quyền khi đang xem ảnh. M05 phân biệt 0 và thiếu. M06 thử camera từ chối và dừng giữa hai bước. M07 dùng chữ 200%, screen reader, xoay và bàn phím.
- Trên Android thử system Back, hủy Activity, quyền vĩnh viễn, thanh điều hướng và preview gần đây. iOS thử vuốt cạnh, sheet, safe area, picker hạn chế, Local Network và Keychain sau mở lại. Ghi giới hạn Android vật lý, không suy rộng T1/T2 từ emulator.
- Luồng xuyên vai trò trên dữ liệu thử có sẵn gồm N mới chưa có MAN → A, N có chu kỳ → E → J → G → C, B → D → W → V → X/Y/O với quyền đúng, W → Q → Z, N mở H/V/Q và B đọc chu kỳ/ảnh. Kiểm âm với tài khoản khác trong bộ thử được phép.
- M01 chỉ kiểm trên Expo Go sau khi đã tải ứng dụng. Ngắt kết nối API để kiểm tra Bước 0 dự phòng. Cài mới hoàn toàn offline nằm ngoài phạm vi nghiệm thu. Hiệu năng release, cấu hình native và push vẫn nằm ngoài khả năng kết luận từ Go. M08 và M09 hoãn, không ghi pass. Không chuyển build để chạy.
- Biên bản từng task gồm commit, ID F/màn/AC, model, OS, bản Go, SDK, backend, điều kiện, bước, mong đợi, thực tế, kết quả PASS/FAIL/BLOCKED/chưa chạy và bằng chứng đã che. Thiếu máy hoặc quyền phải ghi rõ. Không coi Q xanh là đủ cho nghiệm thu máy.

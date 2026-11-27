# F12 · Hồ sơ · diagnoses

## 1. Metadata & Traceability

**Vai trò:** Bác sĩ. **Ưu tiên đề xuất:** P1. **Phụ thuộc:** F07,F11.

BA bác sĩ A0, §6, XLSX 56–57 trong [danh mục nguồn](../00-overview.md). Controller liên quan: AcuteDiagnosisController, ChronicDiagnosisController. Đối chiếu API Design - IT4788.xlsx, sheet ĐẶC TẢ API, các dòng ghi ở §4.

Tài liệu nguồn: [API Design - IT4788.xlsx](<../../docs/API Design - IT4788.xlsx>) · [tieuchi.txt](<../../docs/tieuchi.txt>) · [5.pdf](<../../docs/5.pdf>).

## 2. Scope & User Flows

Chẩn đoán riêng cấp/mạn, phân nhóm CSU/CIndU, đồng mắc, bệnh phụ, phản ánh kết quả lên A0.

Hồ sơ → chẩn đoán CAP/MAN → phân nhóm → lưu → cập nhật tóm tắt A0.

Không ghi chẩn đoán khi bệnh nhân chỉ tự khai. Khi 4008 tải lại loại hồ sơ.

## 3. Screen & UI State Specification

| Điều kiện kiểm tra khi nhập | Phản hồi tại trường |
|---|---|
| record_id đúng loại, cảm ứng khác yêu cầu mô tả | Kiểm tra loại hồ sơ và mô tả chẩn đoán. |

Các trường nhập và hiển thị được liệt kê theo từng thao tác tại §4. Trường chỉ xuất hiện trong response là dữ liệu hiển thị.

Trường lâm sàng theo Bang_bien_Bac_si_v2.docx và DATA_DICTIONARY_SPECIFICATION_v2.0.pdf. Giữ kiểu, đơn vị và điều kiện của nguồn khi ánh xạ sang DTO.

| STT | Khóa | Nhãn | Kiểu UI | Lựa chọn / cấu trúc | Nguồn nhập |
|---|---|---|---|---|---|
| 157 | chan_doan_chinh | 6.1. Chẩn đoán chính (chọn một) | Một lựa chọn | Mày đay tự phát mạn tính (CSU); Mày đay cảm ứng mạn tính (CIndU); CSU + CIndU; Phù mạch đơn thuần | Bác sĩ nhập |
| 158 | phan_nhom_csu | 6.2. Phân nhóm CSU (hiện khi chẩn đoán chính có CSU) | Một lựa chọn | CSU Type I; CSU Type IIb; Chồng lấp CSU Type I + CSU Type IIb; Không xác định | Bác sĩ nhập |
| 159 | phan_nhom_cindu_chinh | 6.3. Phân nhóm CIndU - nhóm chính (hiện khi chẩn đoán chính có CIndU) | Nhiều lựa chọn | Chứng da vẽ nổi; Mày đay cholinergic; Mày đay do lạnh | Bác sĩ nhập |
| 160 | phan_nhom_cindu_khac | — nhóm khác | Nhiều lựa chọn | Mày đay adrenergic; Mày đay do ánh sáng; Mày đay do nóng; Mày đay do nước | Bác sĩ nhập |

| Trạng thái | Màn hình |
|---|---|
| Loading | Hiện tiến độ tại thao tác hiện hành; giữ lựa chọn khi xoay máy. |
| Populated | cập nhật tóm tắt A0. Hiện giá trị server đã xác nhận. |
| Empty | Hiện “Chưa có dữ liệu” sau phản hồi rỗng; chỉ hiện hành động tạo cho người có quyền. |
| Error | Kiểm tra loại hồ sơ và mô tả chẩn đoán. Với lỗi dịch vụ, giữ dữ liệu nhập và cho thử lại. |
| Offline (Cached) | Cache kết luận đã xác nhận; nháp chưa lưu có nhãn riêng. |

## 4. API Integration & Mock Spec

Các path dưới đây đã gồm tiền tố /api/v1; ghép trực tiếp với origin của backend. Gửi Authorization: Bearer JWT cho API riêng tư; login, signup, forgot/reset-password và sàng lọc trước định danh là public. Body dùng application/json, riêng upload dùng multipart/form-data. Trong fixture, body/query/path là tham số truyền đi; http và response là kết quả giả lập. ID và credential đều là dữ liệu QA.

### MEDICAL_RECORD_UPSERT_ACUTE_DIAGNOSIS · [MISMATCH]

PUT `/api/v1/acute-diagnosis` · Excel dòng 56. Excel record_id string, BE Long. Serialize số nguyên ở request và chuẩn hóa ID khi đọc; BE đồng bộ kiểu.

Wire: [MISMATCH] `UpsertAcuteDiagnosisRequest` → `AcuteDiagnosisResponse`, 200 · ADMIN,BAC_SI · [AcuteDiagnosisController](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/controller/AcuteDiagnosisController.java).

```json
{
  "body": {
    "record_id": 62,
    "nhap_vien": false
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "record_id": 62,
      "loai_benh_an": "CAP",
      "nhap_vien": false
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 404 Not Found / 409 Conflict
- 1000: OK
- 2003: Invalid parameter value (interval/int âm)
- 4001: Medical record not found
- 4008: Record type mismatch (hồ sơ không phải CAP)
```

### MEDICAL_RECORDS_UPSERT_CHRONIC_DIANOSIS · [MISMATCH]

PUT `/api/v1/chronic-diagnosis` · Excel dòng 57. Excel record_id string, BE Long. Tách phân nhóm và cờ CIndU theo DTO, không gộp thành một chuỗi hiển thị.

Wire: [MISMATCH] `UpsertChronicDiagnosisRequest` → `ChronicDiagnosisResponse`, 200 · ADMIN,BAC_SI · [ChronicDiagnosisController](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/controller/ChronicDiagnosisController.java).

```json
{
  "body": {
    "record_id": 61,
    "chan_doan_chinh": "CSU"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "record_id": 61,
      "loai_benh_an": "MAN",
      "chan_doan_chinh": "CSU"
    }
  }
}
```

Lỗi nghiệp vụ theo nguồn Excel (khi khác mã thực, ưu tiên ErrorCode và adapter ở trên).

```text
HTTP 200 OK / 400 Bad Request / 404 Not Found / 409 Conflict
- 1000: OK
- 2003: Invalid parameter value (enum sai; cam_ung_khac=true thiếu ghi_ro)
- 4001: Medical record not found
- 4008: Record type mismatch (hồ sơ không phải MAN)
```

### [MISSING] GET `/api/v1/exams/{id}/decision-support`

Hợp đồng mock đề xuất. Không gửi body. Kiểu data `{exam_id: string, status: string, phan_nhom_csu: string}`. 

```json
{
  "path": {
    "id": "1"
  },
  "http": 200,
  "response": {
    "code": "1000",
    "message": "Thành công",
    "data": {
      "exam_id": "82",
      "status": "completed",
      "phan_nhom_csu": "Ghi nhận QA"
    }
  }
}
```


**Schema JSON thật của các DTO dùng ở trên.** int64 là số nguyên JSON; date là YYYY-MM-DD; datetime có offset. Xem annotation ở liên kết DTO và quy tắc theo service tại bảng gap.

| DTO | Khóa JSON và kiểu |
|---|---|
| [AcuteDiagnosisResponse](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/dto/AcuteDiagnosisResponse.java) | `record_id: int64`, `loai_benh_an: string`, `nhap_vien: boolean`, `cd_soc_phan_ve: boolean`, `cd_phan_ve: boolean`, `cd_may_day_cap_nang: boolean`, `cd_may_day_cap_thong_thuong: boolean`, `tien_su_benh_nen_da: string`, `tien_su_benh_nen_ho_hap: string`, `tien_su_benh_nen_tuan_hoan: string`, `tien_su_benh_tim_mach_ghi_ro: string`, `tien_su_benh_tieu_hoa_man_tinh_ghi_ro: string`, `tien_su_benh_nen_tieu_hoa: string`, `nhom_yeu_to_nghi_ngo: string`, `co_nghi_ngo_dot_nay: boolean`, `ten_yeu_to_nghi_ngo: string`, `loai_tien_su: string`, `da_tung_phan_ung_truoc_day: boolean`, `thoi_gian_tiep_xuc_den_khoi_phat: string`, `thoi_gian_keo_dai_tb: string`, `dot_gan_nhat_cach: string`, `tien_su_phan_ve_ghi_ro: string`, `tien_su_di_ung_ghi_ro: string`, `da_dieu_tri_benh_dot_nay: boolean`, `tuoi_lan_dau_bi_benh: int`, `so_lan_may_day_cap_truoc: int`, `benh_phu: string` |
| [ChronicDiagnosisResponse](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/dto/ChronicDiagnosisResponse.java) | `record_id: int64`, `loai_benh_an: string`, `chan_doan_chinh: string`, `phan_nhom_csu: string`, `chung_da_ve_noi: boolean`, `may_day_cholinergic: boolean`, `may_day_do_lanh: boolean`, `may_day_adrenergic: boolean`, `may_day_do_nuoc: boolean`, `may_day_do_anh_sang: boolean`, `may_day_cam_ung_khac: boolean`, `may_day_cam_ung_khac_ghi_ro: string`, `bieu_hien_qua_trinh_benh: string` |
| [UpsertAcuteDiagnosisRequest](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/dto/UpsertAcuteDiagnosisRequest.java) | `record_id: int64`, `nhap_vien: boolean`, `cd_soc_phan_ve: boolean`, `cd_phan_ve: boolean`, `cd_may_day_cap_nang: boolean`, `cd_may_day_cap_thong_thuong: boolean`, `tien_su_benh_nen_da: string`, `tien_su_benh_nen_ho_hap: string`, `tien_su_benh_nen_tuan_hoan: string`, `tien_su_benh_tim_mach_ghi_ro: string`, `tien_su_benh_tieu_hoa_man_tinh_ghi_ro: string`, `tien_su_benh_nen_tieu_hoa: string`, `nhom_yeu_to_nghi_ngo: string`, `co_nghi_ngo_dot_nay: boolean`, `ten_yeu_to_nghi_ngo: string`, `loai_tien_su: string`, `da_tung_phan_ung_truoc_day: boolean`, `thoi_gian_tiep_xuc_den_khoi_phat: string`, `thoi_gian_keo_dai_tb: string`, `dot_gan_nhat_cach: string`, `tien_su_phan_ve_ghi_ro: string`, `tien_su_di_ung_ghi_ro: string`, `da_dieu_tri_benh_dot_nay: boolean`, `tuoi_lan_dau_bi_benh: int`, `so_lan_may_day_cap_truoc: int`, `benh_phu: string` |
| [UpsertChronicDiagnosisRequest](../../backend/src/main/java/com/example/drmayday/features/medicalrecord/dto/UpsertChronicDiagnosisRequest.java) | `record_id: int64`, `chan_doan_chinh: string`, `phan_nhom_csu: string`, `chung_da_ve_noi: boolean`, `may_day_cholinergic: boolean`, `may_day_do_lanh: boolean`, `may_day_adrenergic: boolean`, `may_day_do_nuoc: boolean`, `may_day_do_anh_sang: boolean`, `may_day_cam_ung_khac: boolean`, `may_day_cam_ung_khac_ghi_ro: string`, `bieu_hien_qua_trinh_benh: string` |

**Kịch bản MockDataSource.** Chọn nguồn bằng featureSource["diagnoses"]; cả RemoteDataSource và MockDataSource thực hiện cùng interface DataSource do repository gọi cho các thao tác trên. Không fallback sang mock khi server trả lỗi. Happy trả sau 250 ms, slow sau 2 giây; mô phỏng mất kết nối cả trước gửi và sau khi server đã ghi. Với danh sách, empty trả 200/1000 và data=[]; với Page, content=[], totalElements=0, totalPages=0. Khi có phân trang, seed hai bản khác ID, limit/size=1: trang 1 và 2 mỗi trang một bản, trang 3 rỗng. Với chi tiết không tồn tại trả 404.

```json
{
  "400": {
    "code": "2003",
    "message": "Kiểm tra loại hồ sơ và mô tả chẩn đoán."
  },
  "401": {
    "code": "3002",
    "message": "Phiên hết hạn"
  },
  "403": {
    "code": "3106",
    "message": "Không có quyền"
  },
  "404": {
    "code": "2006",
    "message": "Không tìm thấy tài nguyên"
  },
  "500": {
    "code": "9999",
    "message": "Lỗi hệ thống nội bộ"
  }
}
```


## 5. Offline & Local Storage Behavior

Cache kết luận đã xác nhận; nháp chưa lưu có nhãn riêng. Dữ liệu y tế đã đọc: làm mới sau 5 phút, giới hạn giữ 24 giờ trong phiên hợp lệ. Khi có mạng hiện bản đã lưu và tải mới nền. Hiện giờ tải cuối. Nếu mất phản hồi ghi, tra cứu lại trước khi thử lại. Logout offline vô hiệu khóa và bỏ toàn bộ kết quả request còn chạy. [Quy tắc dùng chung](../02-cross-cutting-concerns.md).

## 6. Edge Cases & Security / RBAC

Không ghi chẩn đoán khi bệnh nhân chỉ tự khai. Khi 4008 tải lại loại hồ sơ. Tách cache theo account, vai trò và nguồn. 401 trên route riêng khóa phiên; 403 chặn mở cả từ deep link. Nếu dữ liệu sai kiểu, báo lỗi đọc dữ liệu, giữ bản đã xác nhận. Disable submit khi pending, khôi phục màn hình sau foreground/rotation chỉ khi phiên còn đúng.

## 7. Acceptance Criteria

Thực hiện trên iPhone thật và Android thật, ghi build, role, nguồn mock/remote và mạng.

- [ ] Với Bác sĩ, hoàn tất đường đi “Hồ sơ → chẩn đoán CAP/MAN → phân nhóm → lưu → cập nhật tóm tắt A0”; xác minh kết quả theo fixture tương ứng.
- [ ] Vi phạm quy tắc “record_id đúng loại, cảm ứng khác yêu cầu mô tả” → thấy “Kiểm tra loại hồ sơ và mô tả chẩn đoán.” và không phát mutation.
- [ ] Không ghi chẩn đoán khi bệnh nhân chỉ tự khai. Khi 4008 tải lại loại hồ sơ.
- [ ] Chọn slow, xoay máy hoặc background/foreground rồi bấm hai lần; chỉ một kết quả được áp dụng.
- [ ] Ngắt mạng, mở lại app, kiểm hành vi §5. Logout offline rồi mở từ Back hoặc thông báo cũ: chỉ vào route công khai.
- [ ] Chạy các lỗi §4, kiểm tra không ghi nhầm cache và có thể thử lại sau khi sửa dữ liệu/kết nối.

- [ ] Gửi record_id CAP tới endpoint mạn → 4008, giữ nguyên kết luận hiện hành.
- [ ] Sau lưu chẩn đoán mạn, quay lại đầu hồ sơ: A0 phản ánh kết luận mới và không cho sửa trực tiếp.

## 8. Implementation Plan Checklist

- [ ] Data/DTO: khai báo port cho thao tác §4; thêm fixture theo ID, quyền và lỗi.
- [ ] Repository/cache: triển khai khóa theo chủ và TTL ở §5, adapter đúng kiểu JSON.
- [ ] State/logic: thực hiện điều kiện §3, chống double-submit và loại callback của phiên cũ.
- [ ] UI: triển khai màn hình theo thứ tự §2 và đủ năm trạng thái.
- [ ] Verification: chạy §7 trên hai thiết bị thật, lưu bằng chứng theo bảy tiêu chí của dự án.

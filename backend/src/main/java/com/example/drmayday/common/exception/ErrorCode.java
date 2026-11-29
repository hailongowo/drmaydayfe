package com.example.drmayday.common.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;

/**
 * Standardized response codes and HTTP status codes used by the DrMayDay system.
 * Refer to the "Response Codes" sheet.
 */
@Getter
public enum ErrorCode {

    // 1xxx - Success
    OK("1000", "Thành công", HttpStatus.OK),
    CREATED("1001", "Tạo thành công", HttpStatus.CREATED),

    // 2xxx - Parameter errors (client errors)
    MISSING_REQUIRED_PARAMETER("2001", "Thiếu tham số bắt buộc", HttpStatus.BAD_REQUEST),
    INVALID_PARAMETER_TYPE("2002", "Kiểu tham số không hợp lệ", HttpStatus.BAD_REQUEST),
    INVALID_PARAMETER_VALUE("2003", "Giá trị tham số không hợp lệ", HttpStatus.BAD_REQUEST),
    INVALID_PHONE_NUMBER_FORMAT("2004", "Định dạng số điện thoại không hợp lệ", HttpStatus.BAD_REQUEST),
    BAD_REQUEST("2005", "Yêu cầu không hợp lệ", HttpStatus.BAD_REQUEST),
    RESOURCE_NOT_FOUND("2006", "Không tìm thấy tài nguyên", HttpStatus.NOT_FOUND),

    // 21xx - Facility business errors (branches and clinics)
    BRANCH_NOT_FOUND("2101", "Không tìm thấy chi nhánh", HttpStatus.NOT_FOUND),
    BRANCH_HAS_DEPENDENCIES("2102", "Chi nhánh vẫn còn phòng khám hoặc nhân viên", HttpStatus.BAD_REQUEST),
    ROOM_NOT_FOUND("2103", "Không tìm thấy phòng khám", HttpStatus.NOT_FOUND),
    ROOM_NAME_ALREADY_EXISTS("2104", "Tên phòng khám đã tồn tại trong chi nhánh này", HttpStatus.CONFLICT),
    ROOM_HAS_EXAM_SESSIONS("2105", "Phòng khám đang có phiên khám", HttpStatus.BAD_REQUEST),
    BRANCH_INACTIVE("2106", "Chi nhánh không hoạt động", HttpStatus.BAD_REQUEST),
    LAST_BRANCH_CANNOT_BE_DELETED("2107", "Không thể xóa chi nhánh cuối cùng", HttpStatus.BAD_REQUEST),
    DEPARTMENT_NOT_FOUND("2108", "Không tìm thấy khoa", HttpStatus.NOT_FOUND),
    DEPARTMENT_NAME_ALREADY_EXISTS("2109", "Tên khoa đã tồn tại trong chi nhánh này", HttpStatus.CONFLICT),
    DEPARTMENT_HAS_ROOMS("2110", "Khoa vẫn còn phòng khám", HttpStatus.BAD_REQUEST),
    DEPARTMENT_BRANCH_MISMATCH("2111", "Khoa không thuộc chi nhánh đã chọn", HttpStatus.BAD_REQUEST),

    // 3xxx - Authentication and authorization errors (Auth & RBAC)
    TOKEN_INVALID("3001", "Token không hợp lệ", HttpStatus.UNAUTHORIZED),
    TOKEN_EXPIRED("3002", "Token đã hết hạn", HttpStatus.UNAUTHORIZED),
    USER_NOT_AUTHENTICATED("3003", "Người dùng chưa được xác thực", HttpStatus.UNAUTHORIZED),
    USER_PHONE_ALREADY_EXISTS("3006", "Số điện thoại người dùng đã tồn tại", HttpStatus.CONFLICT),
    USER_ACCOUNT_NOT_FOUND("3007", "Không tìm thấy tài khoản người dùng", HttpStatus.NOT_FOUND),
    PASSWORD_INCORRECT("3008", "Mật khẩu không chính xác", HttpStatus.UNAUTHORIZED),
    PATIENT_PROFILE_NOT_FOUND("3009", "Không tìm thấy hồ sơ bệnh nhân", HttpStatus.NOT_FOUND),
    EMPLOYEE_PROFILE_NOT_FOUND("3010", "Không tìm thấy hồ sơ nhân viên", HttpStatus.NOT_FOUND),
    PERSON_ALREADY_HAS_USER_ACCOUNT("3011", "Người đã có tài khoản", HttpStatus.CONFLICT),
    PERSON_ALREADY_REGISTERED_AS_PATIENT("3012", "Người đã có hồ sơ bệnh nhân", HttpStatus.CONFLICT),
    PERSON_ALREADY_REGISTERED_AS_EMPLOYEE("3013", "Người đã có hồ sơ nhân viên", HttpStatus.CONFLICT),
    PERSON_NOT_FOUND("3014", "Không tìm thấy người", HttpStatus.NOT_FOUND),
    PATIENT_HIS_CODE_ALREADY_EXISTS("3015", "Mã HIS bệnh nhân đã tồn tại", HttpStatus.CONFLICT),
    HIS_PROFILE_UNLINKED("3016", "Hồ sơ chưa liên kết HIS", HttpStatus.NOT_FOUND),
    ADMIN_ROLE_REQUIRED("3102", "Yêu cầu quyền quản trị viên", HttpStatus.FORBIDDEN),
    DOCTOR_ROLE_REQUIRED("3103", "Yêu cầu quyền bác sĩ", HttpStatus.FORBIDDEN),
    DOCTOR_NOT_ASSIGNED("3105", "Bác sĩ chưa được phân công vào hồ sơ", HttpStatus.BAD_REQUEST),
    CANNOT_ACCESS_ANOTHER_USER_DATA("3106", "Không thể truy cập dữ liệu của người dùng khác", HttpStatus.FORBIDDEN),
    RBAC_NAME_ALREADY_EXISTS("3107", "Tên vai trò hoặc quyền hạn đã tồn tại", HttpStatus.CONFLICT),

    // 4xxx - Medical record and form builder errors
    MEDICAL_RECORD_NOT_FOUND("4001", "Không tìm thấy hồ sơ bệnh án", HttpStatus.NOT_FOUND),
    ACTIVE_MEDICAL_RECORD_REQUIRED("4002", "Yêu cầu hồ sơ bệnh án đang hoạt động", HttpStatus.BAD_REQUEST),
    MEDICAL_RECORD_ALREADY_COMPLETED("4003", "Hồ sơ bệnh án đã hoàn tất", HttpStatus.BAD_REQUEST),
    PATIENT_ALREADY_HAS_ACTIVE_RECORD("4006", "Bệnh nhân đã có hồ sơ bệnh án đang hoạt động", HttpStatus.CONFLICT),
    MEDICAL_RECORD_HAS_CHILD_DATA("4007", "Hồ sơ bệnh án vẫn còn dữ liệu con", HttpStatus.CONFLICT),
    MEDICAL_RECORD_ALREADY_ASSIGNED("1010", "Hồ sơ đã có bác sĩ tiếp nhận", HttpStatus.CONFLICT),
    RECORD_TYPE_MISMATCH("4008", "Loại bệnh án không khớp", HttpStatus.BAD_REQUEST),
    PUSH_INVALID_DEVICE("9101", "Missing or invalid device token", HttpStatus.BAD_REQUEST),
    NOTIFICATION_NOT_FOUND("9102", "Notification not found", HttpStatus.NOT_FOUND),
    CLINICAL_CATALOG_CONFLICT("4601", "Clinical catalog item is duplicated or in use", HttpStatus.CONFLICT),
    PROVOCATION_SESSION_EXISTS("4602", "Provocation session already exists for this exam", HttpStatus.CONFLICT),
    EXAM_NUMBER_ALREADY_EXISTS("4009", "Lần khám đã tồn tại trong hồ sơ", HttpStatus.CONFLICT),
    TEMPLATE_NOT_FOUND("4101", "Không tìm thấy biểu mẫu", HttpStatus.NOT_FOUND),
    IMAGE_FILE_REQUIRED("6001", "Chọn tệp hình ảnh hợp lệ", HttpStatus.BAD_REQUEST),
    ATTACHMENT_NOT_FOUND("6005", "Không tìm thấy tệp đính kèm", HttpStatus.NOT_FOUND),
    IMAGE_FILE_TOO_LARGE("6003", "Tệp ảnh vượt giới hạn dung lượng", HttpStatus.PAYLOAD_TOO_LARGE),
    ATTACHMENT_IN_USE("6007", "Tệp đang được tham chiếu", HttpStatus.CONFLICT),

    // 5xxx - UAS7 score errors
    UAS7_RECORD_ALREADY_EXISTS_TODAY("5002", "Đã tồn tại bản ghi điểm UAS7 trong ngày hôm nay", HttpStatus.CONFLICT),
    UAS7_SCORE_OUT_OF_RANGE("5003", "Điểm ISS7 hoặc HSS7 nằm ngoài khoảng cho phép (0-3)", HttpStatus.BAD_REQUEST),
    UAS7_NO_ACTIVE_RECORD("5004", "Bệnh nhân không có hồ sơ bệnh án đang hoạt động để ghi điểm UAS7", HttpStatus.BAD_REQUEST),
    UAS7_CYCLE_NOT_FOUND("5005", "UAS7 cycle not found", HttpStatus.NOT_FOUND),
    UAS7_CYCLES_OVERLAP("5006", "UAS7 cycles overlap", HttpStatus.CONFLICT),
    UAS7_INVALID_TRANSITION("5007", "Invalid UAS7 cycle transition", HttpStatus.BAD_REQUEST),
    AAS_DUPLICATE_DAY("5011", "AAS diary already exists for this day", HttpStatus.CONFLICT),
    AAS_INVALID_SCORE("5012", "AAS scores must be integers from 0 to 3", HttpStatus.BAD_REQUEST),
    AAS_INCONSISTENT_FIELDS("5013", "AAS scores must match the episode flag", HttpStatus.BAD_REQUEST),
    AAS_NOT_FOUND("5014", "AAS diary not found", HttpStatus.NOT_FOUND),
    ACTIVITY_ASSESSMENT_NOT_FOUND("5009", "Activity assessment not found", HttpStatus.NOT_FOUND),
    PROMS_NOT_FOUND("5010", "PROMs result not found", HttpStatus.NOT_FOUND),
    EXAM_NOT_FOUND("5008", "Không tìm thấy phiên khám", HttpStatus.NOT_FOUND),

    // 7xxx - Lesion detail errors
    LESION_EPISODE_NOT_FOUND("7001", "Lesion episode not found", HttpStatus.NOT_FOUND),
    LESION_LOCATION_NOT_FOUND("7002", "Lesion location not found", HttpStatus.NOT_FOUND),
    LESION_PHOTO_NOT_FOUND("7003", "Lesion photo not found", HttpStatus.NOT_FOUND),
    LESION_INVALID_MILESTONE("7006", "Invalid photo milestone", HttpStatus.BAD_REQUEST),
    LESION_INVALID_SCORE("7007", "Invalid lesion score", HttpStatus.BAD_REQUEST),
    LESION_MISSING_PARENT("7008", "Lesion photo requires an episode or location", HttpStatus.BAD_REQUEST),
    LESION_HAS_CHILDREN("7009", "Remove related lesion data first", HttpStatus.CONFLICT),
    LESION_DETAIL_NOT_FOUND("7010", "Không tìm thấy chi tiết tổn thương", HttpStatus.NOT_FOUND),

    // 80xx - Prescription errors
    PRESCRIPTION_ITEMS_EMPTY("8001", "Đơn thuốc phải có ít nhất một thuốc", HttpStatus.BAD_REQUEST),
    PRESCRIPTION_NOT_FOUND("8003", "Không tìm thấy đơn thuốc", HttpStatus.NOT_FOUND),
    PRESCRIPTION_ITEM_MEDICATION_CONFLICT("8004", "Mỗi thuốc trong đơn phải có đúng một trong hai trường ma_thuoc hoặc ten_thuoc_bo_sung", HttpStatus.BAD_REQUEST),
    MEDICATION_NOT_FOUND("8005", "Mã thuốc không tồn tại trong danh mục thuốc", HttpStatus.NOT_FOUND),

    // 81xx - Lab result errors
    LAB_RESULT_FIELD_TYPE_MISMATCH("8103", "Trường kết quả cận lâm sàng không khớp loại phiên khám", HttpStatus.BAD_REQUEST),
    LAB_RESULT_NOT_FOUND("8104", "Không tìm thấy kết quả cận lâm sàng", HttpStatus.NOT_FOUND),
    ASST_REQUIRES_POSITIVE_SERUM_TEST("8105", "Chỉ được nhập asst_duong_kinh_mm khi test_huyet_thanh_tu_than = Duong tinh", HttpStatus.BAD_REQUEST),

    // 82xx - Stop-medication instruction errors
    STOP_PURPOSE_OTHER_DESCRIPTION_REQUIRED("8201", "Mục đích ngừng thuốc là Khac thì bắt buộc nhập muc_dich_khac_ghi_ro", HttpStatus.BAD_REQUEST),
    STOP_PURPOSE_INVALID("8202", "Mục đích ngừng thuốc không hợp lệ, chỉ chấp nhận: Test huyet thanh tu than, Test kich thich, Khac", HttpStatus.BAD_REQUEST),

    // 9xxx - General system errors
    INTERNAL_SERVER_ERROR("9999", "Lỗi hệ thống nội bộ", HttpStatus.INTERNAL_SERVER_ERROR);

    private final String code;
    private final String message;
    private final HttpStatus httpStatus;

    ErrorCode(String code, String message, HttpStatus httpStatus) {
        this.code = code;
        this.message = message;
        this.httpStatus = httpStatus;
    }
}

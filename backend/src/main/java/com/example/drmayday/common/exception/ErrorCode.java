package com.example.drmayday.common.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;

/**
 * Standardized domain error keys mapped to the public {@link StandardResponseCode} values.
 */
@Getter
public enum ErrorCode {

    // Success
    OK(StandardResponseCode.OK, "Thành công", HttpStatus.OK),
    CREATED(StandardResponseCode.OK, "Tạo thành công", HttpStatus.CREATED),

    // Common request and resource errors
    BAD_REQUEST(StandardResponseCode.INVALID_REQUEST, "Yêu cầu không hợp lệ", HttpStatus.BAD_REQUEST),
    MISSING_REQUIRED_PARAMETER(StandardResponseCode.INVALID_REQUEST, "Thiếu tham số bắt buộc", HttpStatus.BAD_REQUEST),
    INVALID_PARAMETER_TYPE(StandardResponseCode.INVALID_REQUEST, "Kiểu tham số không hợp lệ", HttpStatus.BAD_REQUEST),
    INVALID_PARAMETER_VALUE(StandardResponseCode.INVALID_REQUEST, "Giá trị tham số không hợp lệ", HttpStatus.BAD_REQUEST),
    INVALID_PHONE_NUMBER_FORMAT(StandardResponseCode.INVALID_REQUEST, "Định dạng số điện thoại không hợp lệ", HttpStatus.BAD_REQUEST),
    RESOURCE_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy tài nguyên", HttpStatus.NOT_FOUND),
    RESOURCE_CONFLICT(StandardResponseCode.CONFLICT, "Resource conflict", HttpStatus.CONFLICT),

    // Authentication, identity, and account errors
    TOKEN_INVALID(StandardResponseCode.AUTHENTICATION_REQUIRED, "Token không hợp lệ", HttpStatus.UNAUTHORIZED),
    TOKEN_EXPIRED(StandardResponseCode.AUTHENTICATION_REQUIRED, "Token đã hết hạn", HttpStatus.UNAUTHORIZED),
    USER_NOT_AUTHENTICATED(StandardResponseCode.AUTHENTICATION_REQUIRED, "Người dùng chưa được xác thực", HttpStatus.UNAUTHORIZED),
    PASSWORD_INCORRECT(StandardResponseCode.INVALID_CREDENTIALS, "Mật khẩu không chính xác", HttpStatus.UNAUTHORIZED),
    CODE_VERIFY_INCORRECT(StandardResponseCode.VERIFICATION_FAILED, "Mã xác thực không đúng", HttpStatus.BAD_REQUEST),
    PASSWORD_RESET_TOKEN_INVALID(StandardResponseCode.VERIFICATION_FAILED, "Mã khôi phục mật khẩu không hợp lệ hoặc đã hết hạn", HttpStatus.UNAUTHORIZED),
    REFRESH_TOKEN_INVALID(StandardResponseCode.VERIFICATION_FAILED, "Refresh token không hợp lệ hoặc đã hết hạn", HttpStatus.UNAUTHORIZED),
    PASSWORD_RESET_RATE_LIMIT_EXCEEDED(StandardResponseCode.RATE_LIMITED, "Quá nhiều yêu cầu khôi phục mật khẩu", HttpStatus.TOO_MANY_REQUESTS),
    EMPLOYEE_PROFILE_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy hồ sơ nhân viên", HttpStatus.NOT_FOUND),
    NO_DATA_OR_END_OF_LIST(StandardResponseCode.RESOURCE_NOT_FOUND, "Không có dữ liệu hoặc đã hết danh sách", HttpStatus.NOT_FOUND),
    PATIENT_PROFILE_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy hồ sơ bệnh nhân", HttpStatus.NOT_FOUND),
    PERSON_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy người", HttpStatus.NOT_FOUND),
    USER_ACCOUNT_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy tài khoản người dùng", HttpStatus.NOT_FOUND),
    PATIENT_ROLE_NOT_CONFIGURED(StandardResponseCode.INTERNAL_ERROR, "Hệ thống chưa cấu hình vai trò bệnh nhân", HttpStatus.INTERNAL_SERVER_ERROR),
    PATIENT_HIS_CODE_ALREADY_EXISTS(StandardResponseCode.CONFLICT, "Mã HIS bệnh nhân đã tồn tại", HttpStatus.CONFLICT),
    PERSON_ALREADY_HAS_USER_ACCOUNT(StandardResponseCode.CONFLICT, "Người đã có tài khoản", HttpStatus.CONFLICT),
    PERSON_ALREADY_REGISTERED_AS_PATIENT(StandardResponseCode.CONFLICT, "Người đã có hồ sơ bệnh nhân", HttpStatus.CONFLICT),
    PERSON_ALREADY_REGISTERED_AS_EMPLOYEE(StandardResponseCode.CONFLICT, "Người đã có hồ sơ nhân viên", HttpStatus.CONFLICT),
    USER_PHONE_ALREADY_EXISTS(StandardResponseCode.CONFLICT, "Số điện thoại người dùng đã tồn tại", HttpStatus.CONFLICT),
    USERNAME_ALREADY_EXISTS(StandardResponseCode.CONFLICT, "Tên đăng nhập đã tồn tại", HttpStatus.CONFLICT),

    // Facility errors
    BRANCH_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy chi nhánh", HttpStatus.NOT_FOUND),
    CLINIC_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy phòng khám", HttpStatus.NOT_FOUND),
    BRANCH_HAS_DEPENDENCIES(StandardResponseCode.CONFLICT, "Chi nhánh vẫn còn phòng khám hoặc nhân viên", HttpStatus.CONFLICT),
    CLINIC_HAS_EXAM_SESSIONS(StandardResponseCode.CONFLICT, "Phòng khám đang có phiên khám", HttpStatus.CONFLICT),
    CLINIC_NAME_ALREADY_EXISTS(StandardResponseCode.CONFLICT, "Tên phòng khám đã tồn tại trong chi nhánh này", HttpStatus.CONFLICT),

    // Authorization and role/permission errors
    ADMIN_ROLE_REQUIRED(StandardResponseCode.ACCESS_DENIED, "Yêu cầu quyền quản trị viên", HttpStatus.FORBIDDEN),
    CANNOT_ACCESS_ANOTHER_USER_DATA(StandardResponseCode.ACCESS_DENIED, "Không thể truy cập dữ liệu của người dùng khác", HttpStatus.FORBIDDEN),
    DOCTOR_NOT_ASSIGNED(StandardResponseCode.ACCESS_DENIED, "Bác sĩ chưa được phân công vào hồ sơ", HttpStatus.FORBIDDEN),
    DOCTOR_ROLE_REQUIRED(StandardResponseCode.ACCESS_DENIED, "Yêu cầu quyền bác sĩ", HttpStatus.FORBIDDEN),
    ROLE_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy vai trò", HttpStatus.NOT_FOUND),
    PERMISSION_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy quyền hạn", HttpStatus.NOT_FOUND),
    PERMISSION_ALREADY_EXISTS(StandardResponseCode.CONFLICT, "Tên quyền hạn đã tồn tại", HttpStatus.CONFLICT),
    ROLE_ALREADY_EXISTS(StandardResponseCode.CONFLICT, "Tên vai trò đã tồn tại", HttpStatus.CONFLICT),
    ROLE_IN_USE(StandardResponseCode.CONFLICT, "Vai trò đang được sử dụng bởi tài khoản", HttpStatus.CONFLICT),

    // Medical record and exam errors
    MEDICAL_RECORD_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy hồ sơ bệnh án", HttpStatus.NOT_FOUND),
    EXAM_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy phiên khám", HttpStatus.NOT_FOUND),
    TEMPLATE_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy biểu mẫu", HttpStatus.NOT_FOUND),
    TEMPLATE_CODE_ALREADY_EXISTS(StandardResponseCode.CONFLICT, "Mã mẫu phiếu đã tồn tại", HttpStatus.CONFLICT),
    QUESTION_ID_ALREADY_EXISTS(StandardResponseCode.CONFLICT, "Mã câu hỏi đã tồn tại", HttpStatus.CONFLICT),
    TEMPLATE_SECTION_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy phần của mẫu phiếu", HttpStatus.NOT_FOUND),
    TEMPLATE_QUESTION_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy câu hỏi của mẫu phiếu", HttpStatus.NOT_FOUND),
    TEMPLATE_IN_USE(StandardResponseCode.CONFLICT, "Mẫu phiếu đã được dùng để tạo hồ sơ bệnh án", HttpStatus.CONFLICT),
    TEMPLATE_INACTIVE(StandardResponseCode.CONFLICT, "Mẫu phiếu đã ngừng sử dụng", HttpStatus.CONFLICT),
    QUESTION_HAS_ANSWERS(StandardResponseCode.CONFLICT, "Câu hỏi đã có câu trả lời", HttpStatus.CONFLICT),
    QUESTION_HAS_CHILDREN(StandardResponseCode.CONFLICT, "Câu hỏi đang là câu hỏi cha của câu hỏi khác", HttpStatus.CONFLICT),
    SECTION_HAS_ANSWERS(StandardResponseCode.CONFLICT, "Phần của mẫu phiếu đã có câu trả lời", HttpStatus.CONFLICT),
    OPTION_IN_USE(StandardResponseCode.CONFLICT, "Lựa chọn đã được dùng trong câu trả lời", HttpStatus.CONFLICT),
    TEMPLATE_BUSY(StandardResponseCode.CONFLICT, "Mẫu phiếu đang được cập nhật, vui lòng thử lại", HttpStatus.CONFLICT),
    ANSWER_INVALID(StandardResponseCode.INVALID_REQUEST, "Câu trả lời không hợp lệ hoặc không thuộc mẫu phiếu", HttpStatus.BAD_REQUEST),
    FORM_SECTION_NOT_FOR_PATIENT(StandardResponseCode.ACCESS_DENIED, "Bệnh nhân không được điền phần này của mẫu phiếu", HttpStatus.FORBIDDEN),
    ACTIVE_MEDICAL_RECORD_REQUIRED(StandardResponseCode.CONFLICT, "Yêu cầu hồ sơ bệnh án đang hoạt động", HttpStatus.CONFLICT),
    MEDICAL_RECORD_ALREADY_COMPLETED(StandardResponseCode.CONFLICT, "Hồ sơ bệnh án đã hoàn tất", HttpStatus.CONFLICT),
    MEDICAL_RECORD_INVALID_STATUS_TRANSITION(StandardResponseCode.CONFLICT, "Không thể chuyển hồ sơ bệnh án sang trạng thái này", HttpStatus.CONFLICT),
    PATIENT_ALREADY_HAS_ACTIVE_RECORD(StandardResponseCode.CONFLICT, "Bệnh nhân đã có hồ sơ bệnh án đang hoạt động", HttpStatus.CONFLICT),
    MEDICAL_RECORD_HAS_CHILD_DATA(StandardResponseCode.CONFLICT, "Hồ sơ bệnh án vẫn còn dữ liệu con", HttpStatus.CONFLICT),
    DUPLICATE_EXAM_SEQUENCE(StandardResponseCode.CONFLICT, "Số thứ tự phiên khám đã tồn tại trong hồ sơ", HttpStatus.CONFLICT),
    RECORD_TYPE_MISMATCH(StandardResponseCode.INVALID_REQUEST, "Loại bệnh án không khớp", HttpStatus.BAD_REQUEST),

    // Pre-visit report errors
    EXAM_FOLLOW_UP_NOT_SCHEDULED(StandardResponseCode.CONFLICT, "Phiên khám chưa hoàn tất hoặc chưa có lịch hẹn tái khám", HttpStatus.CONFLICT),
    PRE_VISIT_REPORT_LOCKED(StandardResponseCode.CONFLICT, "Báo cáo trước tái khám đã khoá vì bác sĩ đã mở phiên tái khám", HttpStatus.CONFLICT),
    PRE_VISIT_REPORT_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Chưa có báo cáo trước tái khám cho phiên khám này", HttpStatus.NOT_FOUND),

    // UAS7 score errors
    UAS7_CYCLE_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy chu kỳ theo dõi UAS7", HttpStatus.NOT_FOUND),
    UAS7_SCORE_OUT_OF_RANGE(StandardResponseCode.INVALID_REQUEST, "Điểm ISS7 hoặc HSS7 nằm ngoài khoảng cho phép (0-3)", HttpStatus.BAD_REQUEST),
    UAS7_INVALID_CYCLE_STATUS_TRANSITION(StandardResponseCode.INVALID_REQUEST, "Chuyển đổi trạng thái chu kỳ UAS7 không hợp lệ", HttpStatus.BAD_REQUEST),
    UAS7_NO_ACTIVE_RECORD(StandardResponseCode.CONFLICT, "Bệnh nhân không có hồ sơ bệnh án đang hoạt động để ghi điểm UAS7", HttpStatus.CONFLICT),
    UAS7_OVERLAPPING_CYCLE(StandardResponseCode.CONFLICT, "Đã tồn tại chu kỳ theo dõi UAS7 đang hoạt động bị trùng thời gian", HttpStatus.CONFLICT),
    UAS7_RECORD_ALREADY_EXISTS_TODAY(StandardResponseCode.CONFLICT, "Đã tồn tại bản ghi điểm UAS7 trong ngày hôm nay", HttpStatus.CONFLICT),

    // AAS7 diary errors
    AAS7_SCORE_OUT_OF_RANGE(StandardResponseCode.INVALID_REQUEST, "Điểm AAS thành phần nằm ngoài khoảng cho phép (0-3)", HttpStatus.BAD_REQUEST),
    AAS7_RECORD_ALREADY_EXISTS_TODAY(StandardResponseCode.CONFLICT, "Đã tồn tại nhật ký AAS trong ngày", HttpStatus.CONFLICT),

    // Lesion tracking and detail errors
    LESION_EPISODE_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy đợt tổn thương da", HttpStatus.NOT_FOUND),
    LESION_LOCATION_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy vị trí tổn thương", HttpStatus.NOT_FOUND),
    LESION_PHOTO_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy ảnh tổn thương", HttpStatus.NOT_FOUND),
    LESION_DETAIL_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy chi tiết tổn thương", HttpStatus.NOT_FOUND),
    LESION_NAME_CANNOT_BE_EMPTY(StandardResponseCode.INVALID_REQUEST, "Tên đợt tổn thương không được để trống", HttpStatus.BAD_REQUEST),
    BODY_PART_CANNOT_BE_EMPTY(StandardResponseCode.INVALID_REQUEST, "Vị trí cơ thể tổn thương không được để trống", HttpStatus.BAD_REQUEST),
    INVALID_MILESTONE_VALUE(StandardResponseCode.INVALID_REQUEST, "Mốc tiến triển không hợp lệ (Phải là start, peak, hoặc normal)", HttpStatus.BAD_REQUEST),
    SYMPTOM_SCORE_OUT_OF_RANGE(StandardResponseCode.INVALID_REQUEST, "Điểm số triệu chứng (ngứa, đau, rát) nằm ngoài khoảng 0-10", HttpStatus.BAD_REQUEST),
    PHOTO_NEEDS_EPISODE_OR_LOCATION(StandardResponseCode.INVALID_REQUEST, "Ảnh phải gắn với đợt hoặc vị trí tổn thương", HttpStatus.BAD_REQUEST),
    EPISODE_HAS_CHILD_DATA(StandardResponseCode.CONFLICT, "Đợt tổn thương vẫn còn vị trí hoặc hình ảnh đính kèm", HttpStatus.CONFLICT),

    // Media and attachment errors
    ATTACHMENT_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy tệp đính kèm", HttpStatus.NOT_FOUND),
    FILE_SIZE_EXCEEDS_LIMIT(StandardResponseCode.FILE_TOO_LARGE, "Dung lượng tệp vượt quá giới hạn", HttpStatus.CONTENT_TOO_LARGE),
    UNSUPPORTED_MEDIA_TYPE(StandardResponseCode.UNSUPPORTED_MEDIA_TYPE, "Loại tệp không được hỗ trợ", HttpStatus.UNSUPPORTED_MEDIA_TYPE),
    FILE_URL_SIGNATURE_INVALID(StandardResponseCode.ACCESS_DENIED, "Đường dẫn tải tệp không hợp lệ hoặc đã hết hạn", HttpStatus.FORBIDDEN),
    ATTACHMENT_IN_USE(StandardResponseCode.CONFLICT, "Tệp đính kèm đang được sử dụng bởi ảnh tổn thương", HttpStatus.CONFLICT),
    IMAGE_FILE_REQUIRED(StandardResponseCode.INVALID_REQUEST, "Tệp hình ảnh là bắt buộc", HttpStatus.BAD_REQUEST),
    MAXIMUM_NUMBER_OF_IMAGES(StandardResponseCode.INVALID_REQUEST, "Số lượng ảnh vượt quá giới hạn cho phép", HttpStatus.BAD_REQUEST),
    UPLOAD_FILE_FAILED(StandardResponseCode.INTERNAL_ERROR, "Tải tệp lên thất bại", HttpStatus.INTERNAL_SERVER_ERROR),
    ANSWER_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy câu trả lời", HttpStatus.NOT_FOUND),
    NOTIFICATION_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy thông báo", HttpStatus.NOT_FOUND),
    REQUEST_LOG_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy log request (có thể đã hết hạn)", HttpStatus.NOT_FOUND),
    ANSWER_IMAGE_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy ảnh câu trả lời", HttpStatus.NOT_FOUND),
    ANSWER_IMAGE_ALREADY_EXISTS(StandardResponseCode.CONFLICT, "Ảnh đã được gắn vào câu trả lời này", HttpStatus.CONFLICT),

    // Prescription errors
    PRESCRIPTION_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy đơn thuốc", HttpStatus.NOT_FOUND),
    MEDICATION_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Mã thuốc không tồn tại trong danh mục thuốc", HttpStatus.NOT_FOUND),
    PRESCRIPTION_ITEMS_EMPTY(StandardResponseCode.INVALID_REQUEST, "Đơn thuốc phải có ít nhất một thuốc", HttpStatus.BAD_REQUEST),
    PRESCRIPTION_ITEM_MEDICATION_CONFLICT(StandardResponseCode.INVALID_REQUEST, "Mỗi thuốc trong đơn phải có đúng một trong hai trường ma_thuoc hoặc ten_thuoc_bo_sung", HttpStatus.BAD_REQUEST),

    // Lab result errors
    LAB_RESULT_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy kết quả cận lâm sàng", HttpStatus.NOT_FOUND),
    LAB_RESULT_FIELD_TYPE_MISMATCH(StandardResponseCode.INVALID_REQUEST, "Trường kết quả cận lâm sàng không khớp loại phiên khám", HttpStatus.BAD_REQUEST),
    ASST_REQUIRES_POSITIVE_SERUM_TEST(StandardResponseCode.INVALID_REQUEST, "Chỉ được nhập asst_duong_kinh_mm khi test_huyet_thanh_tu_than = Duong tinh", HttpStatus.BAD_REQUEST),

    // Medication stop instructions
    STOP_PURPOSE_OTHER_DESCRIPTION_REQUIRED(StandardResponseCode.INVALID_REQUEST, "Mục đích ngừng thuốc là Khac thì bắt buộc nhập muc_dich_khac_ghi_ro", HttpStatus.BAD_REQUEST),
    STOP_PURPOSE_INVALID(StandardResponseCode.INVALID_REQUEST, "Mục đích ngừng thuốc không hợp lệ, chỉ chấp nhận: Test huyet thanh tu than, Test kich thich, Khac", HttpStatus.BAD_REQUEST),

    // Provocation test types and CIndU stimulation tests
    TEST_TYPE_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy loại nghiệm pháp kích thích", HttpStatus.NOT_FOUND),
    STIMULATION_TEST_RESULT_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy dòng kết quả test kích thích", HttpStatus.NOT_FOUND),
    TEST_TYPE_ALREADY_EXISTS(StandardResponseCode.CONFLICT, "Tên loại nghiệm pháp kích thích đã tồn tại", HttpStatus.CONFLICT),
    TEST_TYPE_IN_USE(StandardResponseCode.CONFLICT, "Loại nghiệm pháp đang được kết quả test tham chiếu", HttpStatus.CONFLICT),

    // Triage and red-flag screening errors
    RED_ALERT_SCREENING_NOT_FOUND(StandardResponseCode.RESOURCE_NOT_FOUND, "Không tìm thấy lượt sàng lọc báo động đỏ", HttpStatus.NOT_FOUND),
    RED_ALERT_ALREADY_ATTACHED(StandardResponseCode.CONFLICT, "Lượt sàng lọc báo động đỏ đã được gắn cho bệnh nhân khác", HttpStatus.CONFLICT),
    RED_ALERT_NO_ANAPHYLAXIS_RISK(StandardResponseCode.CONFLICT, "Lượt sàng lọc không có nguy cơ phản vệ nên không thể ghi nhận gọi cấp cứu", HttpStatus.CONFLICT),

    // General HTTP and system errors
    METHOD_INVALID(StandardResponseCode.INVALID_REQUEST, "Phương thức HTTP không hợp lệ", HttpStatus.METHOD_NOT_ALLOWED),
    CANNOT_CONNECT_TO_DB(StandardResponseCode.SERVICE_UNAVAILABLE, "Không thể kết nối cơ sở dữ liệu", HttpStatus.SERVICE_UNAVAILABLE),
    UNKNOWN_ERROR(StandardResponseCode.INTERNAL_ERROR, "Lỗi không xác định", HttpStatus.INTERNAL_SERVER_ERROR),
    INTERNAL_SERVER_ERROR(StandardResponseCode.INTERNAL_ERROR, "Lỗi hệ thống nội bộ", HttpStatus.INTERNAL_SERVER_ERROR);

    private final StandardResponseCode standardCode;
    private final String message;
    private final HttpStatus httpStatus;

    ErrorCode(StandardResponseCode standardCode, String message, HttpStatus httpStatus) {
        this.standardCode = standardCode;
        this.message = message;
        this.httpStatus = httpStatus;
    }

    /** Returns the canonical response code string from {@link StandardResponseCode}. */
    public String getCode() {
        return standardCode.getCode();
    }

    /** Returns the canonical English message defined by {@link StandardResponseCode}. */
    public String getStandardMessage() {
        return standardCode.getMessage();
    }
}

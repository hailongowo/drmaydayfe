package com.example.drmayday.common.dto;

import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.exception.StandardResponseCode;
import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Standardizes response data for all APIs in the DrMayDay system.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@JsonInclude(JsonInclude.Include.NON_NULL)
public class BaseResponse<T> {

    @Builder.Default
    private String code = StandardResponseCode.OK.getCode();

    @Builder.Default
    private String message = "Thành công";

    private T data;

    public static <T> BaseResponse<T> ok() {
        return BaseResponse.<T>builder()
                .code(StandardResponseCode.OK.getCode())
                .message("Thành công")
                .build();
    }

    public static <T> BaseResponse<T> ok(T data) {
        return BaseResponse.<T>builder()
                .code(StandardResponseCode.OK.getCode())
                .message("Thành công")
                .data(data)
                .build();
    }

    public static <T> BaseResponse<T> success(T data) {
        return ok(data);
    }

    public static <T> BaseResponse<T> success(String message, T data) {
        return BaseResponse.<T>builder()
                .code(StandardResponseCode.OK.getCode())
                .message(message)
                .data(data)
                .build();
    }

    public static <T> BaseResponse<T> created(T data) {
        return BaseResponse.<T>builder()
                .code(StandardResponseCode.OK.getCode())
                .message("Tạo thành công")
                .data(data)
                .build();
    }

    public static <T> BaseResponse<T> created(String message, T data) {
        return BaseResponse.<T>builder()
                .code(StandardResponseCode.OK.getCode())
                .message(message)
                .data(data)
                .build();
    }

    public static <T> BaseResponse<T> noData(T data) {
        return ok(data);
    }

    public static <T> BaseResponse<T> paged(T data, int requestedPage, boolean empty) {
        return ok(data);
    }

    public static BaseResponse<ErrorDetail> error(ErrorCode errorCode) {
        return error(errorCode, (ErrorDetail) null);
    }

    public static BaseResponse<ErrorDetail> error(ErrorCode errorCode, String message, ErrorDetail detail) {
        return BaseResponse.<ErrorDetail>builder()
                .code(errorCode.getCode())
                .message(message)
                .data(detail)
                .build();
    }

    public static BaseResponse<ErrorDetail> error(ErrorCode errorCode, ErrorDetail detail) {
        return BaseResponse.<ErrorDetail>builder()
                .code(errorCode.getCode())
                .message(errorCode.getStandardMessage())
                .data(detail)
                .build();
    }
}

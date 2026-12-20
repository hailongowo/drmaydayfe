package com.example.drmayday.features.form.service.impl;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.orm.jpa.JpaSystemException;

import java.sql.SQLException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;

class FormLockSupportTest {

    private final FormLockSupport locks = new FormLockSupport();

    private AppException thrownBy(RuntimeException failure) {
        return assertThrows(AppException.class, () -> locks.translate(ErrorCode.QUESTION_HAS_ANSWERS, () -> {
            throw failure;
        }));
    }

    @Nested
    @DisplayName("translate")
    class Translate {

        @Test
        @DisplayName("[Happy Path] Trả nguyên kết quả của phần thân khi không có lỗi")
        void returnsResult() {
            assertEquals("ok", locks.translate(ErrorCode.QUESTION_HAS_ANSWERS, () -> "ok"));
        }

        @Test
        @DisplayName("[Exception Path] Lỗi khóa của Spring (hết thời gian chờ, bế tắc) thành 409 TEMPLATE_BUSY với message tiếng Việt")
        void lockFailures() {
            AppException busy = thrownBy(new CannotAcquireLockException("timeout"));
            assertEquals(ErrorCode.TEMPLATE_BUSY, busy.getErrorCode());
            assertEquals(ErrorCode.TEMPLATE_BUSY.getMessage(), busy.getCustomMessage());
            assertEquals(ErrorCode.TEMPLATE_BUSY, thrownBy(new PessimisticLockingFailureException("deadlock")).getErrorCode());
        }

        @Test
        @DisplayName("[Exception Path] SQLState 55P03 và 40P01 nằm sâu trong chuỗi nguyên nhân cũng thành TEMPLATE_BUSY")
        void sqlStates() {
            for (String state : new String[]{"55P03", "40P01"}) {
                RuntimeException wrapped = new JpaSystemException(new jakarta.persistence.PersistenceException(
                        "failed", new SQLException("lock", state)));
                assertEquals(ErrorCode.TEMPLATE_BUSY, thrownBy(wrapped).getErrorCode());
            }
        }

        @Test
        @DisplayName("[Exception Path] Khóa ngoại câu trả lời của câu hỏi thành lỗi do bên gọi chọn, của lựa chọn thành OPTION_IN_USE")
        void foreignKeys() {
            assertEquals(ErrorCode.QUESTION_HAS_ANSWERS,
                    thrownBy(new DataIntegrityViolationException("violates FK_CAUTRALOI_CAUHOIMAUPHIEU")).getErrorCode());
            assertEquals(ErrorCode.OPTION_IN_USE,
                    thrownBy(new DataIntegrityViolationException("violates fk_cautraloi_luachoncauhoi")).getErrorCode());
        }

        @Test
        @DisplayName("[Alternate Path] AppException có sẵn đi qua nguyên vẹn, lỗi không liên quan được ném lại nguyên")
        void passesThrough() {
            AppException original = new AppException(ErrorCode.TEMPLATE_NOT_FOUND);
            assertSame(original, thrownBy(original));
            DataIntegrityViolationException other = new DataIntegrityViolationException("not null violation");
            assertSame(other, assertThrows(DataIntegrityViolationException.class, () ->
                    locks.translate(ErrorCode.QUESTION_HAS_ANSWERS, () -> {
                        throw other;
                    })));
        }
    }

    @Nested
    @DisplayName("conflict")
    class Conflict {
        @Test
        @DisplayName("[Happy Path] Mang message tiếng Việt của mã lỗi để client phân biệt các lỗi 409")
        void carriesMessage() {
            AppException exception = FormLockSupport.conflict(ErrorCode.OPTION_IN_USE);
            assertEquals(ErrorCode.OPTION_IN_USE, exception.getErrorCode());
            assertEquals("Lựa chọn đã được dùng trong câu trả lời", exception.getCustomMessage());
        }
    }
}

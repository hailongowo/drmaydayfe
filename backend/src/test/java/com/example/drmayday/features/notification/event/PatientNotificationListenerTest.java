package com.example.drmayday.features.notification.event;

import com.example.drmayday.features.notification.service.PatientNotificationWriter;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PatientNotificationListenerTest {

    @Mock private PatientNotificationWriter writer;
    @InjectMocks private PatientNotificationListener listener;

    private static final PatientNotificationEvent EVENT = new PatientNotificationEvent(
            9L, PatientNotificationEvent.TYPE_GENERAL, "Đơn thuốc mới", "Nội dung", "4");

    @Test
    @DisplayName("[Happy Path] Chuyển sự kiện cho writer")
    void onPatientNotification_writes() {
        listener.onPatientNotification(EVENT);

        verify(writer).create(EVENT);
    }

    @Test
    @DisplayName("[Exception Path] Lỗi khi ghi thông báo không lan ra request đã thành công")
    void onPatientNotification_writerFails_swallowed() {
        when(writer.create(EVENT)).thenThrow(new IllegalStateException("db down"));

        assertDoesNotThrow(() -> listener.onPatientNotification(EVENT));
    }
}

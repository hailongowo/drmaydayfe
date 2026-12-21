package com.example.drmayday.features.notification.service;

import com.example.drmayday.entity.Notification;
import com.example.drmayday.features.notification.event.PatientNotificationEvent;
import com.example.drmayday.repository.NotificationRepository;
import com.example.drmayday.repository.UserAccountRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PatientNotificationWriterTest {

    @Mock private NotificationRepository notificationRepository;
    @Mock private UserAccountRepository userAccountRepository;
    @InjectMocks private PatientNotificationWriter writer;

    private static final PatientNotificationEvent EVENT = new PatientNotificationEvent(
            9L, PatientNotificationEvent.TYPE_LAB_RESULT, "Đã có kết quả cận lâm sàng", "Nội dung", "12");

    @Test
    @DisplayName("[Happy Path] Ghi thông báo chưa đọc vào hộp thư của tài khoản bệnh nhân")
    void create_savesUnreadNotificationForAccount() {
        when(userAccountRepository.findAccountIdByPersonId(9L)).thenReturn(Optional.of(77L));

        assertTrue(writer.create(EVENT));

        ArgumentCaptor<Notification> saved = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository).save(saved.capture());
        assertEquals(77L, saved.getValue().getUserId());
        assertEquals("lab_result", saved.getValue().getType());
        assertEquals("Đã có kết quả cận lâm sàng", saved.getValue().getTitle());
        assertEquals("Nội dung", saved.getValue().getBody());
        assertEquals("12", saved.getValue().getReferenceId());
        assertFalse(saved.getValue().isRead());
    }

    @Test
    @DisplayName("[Alternate Path] Bệnh nhân chưa có tài khoản thì bỏ qua")
    void create_patientWithoutAccount_skips() {
        when(userAccountRepository.findAccountIdByPersonId(9L)).thenReturn(Optional.empty());

        assertFalse(writer.create(EVENT));

        verify(notificationRepository, never()).save(any());
    }

    @Test
    @DisplayName("[Alternate Path] createIfAbsent không ghi trùng thông báo đã có")
    void createIfAbsent_existing_skips() {
        when(userAccountRepository.findAccountIdByPersonId(9L)).thenReturn(Optional.of(77L));
        when(notificationRepository.existsByUserIdAndTypeAndReferenceIdAndTitle(
                77L, "lab_result", "12", "Đã có kết quả cận lâm sàng")).thenReturn(true);

        assertFalse(writer.createIfAbsent(EVENT));

        verify(notificationRepository, never()).save(any());
    }

    @Test
    @DisplayName("[Happy Path] createIfAbsent ghi khi chưa có")
    void createIfAbsent_new_saves() {
        when(userAccountRepository.findAccountIdByPersonId(9L)).thenReturn(Optional.of(77L));
        when(notificationRepository.existsByUserIdAndTypeAndReferenceIdAndTitle(
                77L, "lab_result", "12", "Đã có kết quả cận lâm sàng")).thenReturn(false);

        assertTrue(writer.createIfAbsent(EVENT));

        verify(notificationRepository).save(any(Notification.class));
    }
}

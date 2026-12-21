package com.example.drmayday.features.notification.scheduler;

import com.example.drmayday.features.notification.event.PatientNotificationEvent;
import com.example.drmayday.features.notification.service.PatientNotificationWriter;
import com.example.drmayday.repository.MedicalVisitRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FollowUpReminderSchedulerTest {

    @Mock private MedicalVisitRepository visitRepository;
    @Mock private PatientNotificationWriter writer;

    private static MedicalVisitRepository.FollowUpView followUp(long examId, long patientId, LocalDate date) {
        return new MedicalVisitRepository.FollowUpView() {
            public Long getExamId() { return examId; }
            public LocalDate getFollowUpDate() { return date; }
            public Long getPatientId() { return patientId; }
        };
    }

    @Test
    @DisplayName("[Happy Path] Job lúc 7h giờ Việt Nam nhắc các lịch tái khám của ngày mai")
    void remindTomorrowFollowUps_usesVietnamTomorrow() {
        // 2026-12-21 23:30 UTC is already 2026-12-22 06:30 in Vietnam, so "tomorrow" is the 23rd.
        Clock clock = Clock.fixed(Instant.parse("2026-12-21T23:30:00Z"), ZoneOffset.UTC);
        LocalDate tomorrow = LocalDate.of(2026, 12, 23);
        when(visitRepository.findPendingFollowUpsOn(tomorrow)).thenReturn(List.of(followUp(12L, 9L, tomorrow)));
        when(writer.createIfAbsent(any())).thenReturn(true);

        new FollowUpReminderScheduler(visitRepository, writer, clock).remindTomorrowFollowUps();

        ArgumentCaptor<PatientNotificationEvent> event = ArgumentCaptor.forClass(PatientNotificationEvent.class);
        verify(writer).createIfAbsent(event.capture());
        assertEquals(9L, event.getValue().patientId());
        assertEquals("appointment", event.getValue().type());
        assertEquals("Nhắc lịch tái khám", event.getValue().title());
        assertEquals("12", event.getValue().referenceId());
        assertTrue(event.getValue().body().contains("23/12/2026"));
    }

    @Test
    @DisplayName("[Alternate Path] Đếm chỉ thông báo mới; lỗi một bệnh nhân không chặn người khác")
    void sendReminders_countsNewAndContinuesAfterError() {
        LocalDate date = LocalDate.of(2026, 12, 23);
        when(visitRepository.findPendingFollowUpsOn(date)).thenReturn(List.of(
                followUp(1L, 7L, date), followUp(2L, 8L, date), followUp(3L, 9L, date)));
        when(writer.createIfAbsent(any()))
                .thenThrow(new IllegalStateException("boom"))
                .thenReturn(false)
                .thenReturn(true);

        int sent = new FollowUpReminderScheduler(visitRepository, writer, Clock.systemUTC()).sendReminders(date);

        assertEquals(1, sent);
        verify(writer, times(3)).createIfAbsent(any());
    }
}

package com.example.drmayday.features.notification.event;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;

/** The Vietnamese texts of the notifications the system creates, kept in one place. */
public final class PatientNotificationMessages {

    public static final String FOLLOW_UP_REMINDER_TITLE = "Nhắc lịch tái khám";
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private PatientNotificationMessages() {
    }

    public static PatientNotificationEvent followUpScheduled(Long patientId, Long examId, LocalDate followUpDate,
                                                             boolean changed) {
        String title = changed ? "Lịch tái khám đã thay đổi" : "Lịch hẹn tái khám";
        String body = (changed ? "Lịch tái khám của bạn được đổi sang ngày " : "Bác sĩ đã hẹn bạn tái khám vào ngày ")
                + DATE.format(followUpDate)
                + ". Trước buổi tái khám, vui lòng trả lời câu hỏi trước phiên khám trên ứng dụng.";
        return new PatientNotificationEvent(patientId, PatientNotificationEvent.TYPE_APPOINTMENT, title, body,
                String.valueOf(examId));
    }

    public static PatientNotificationEvent followUpReminder(Long patientId, Long examId, LocalDate followUpDate) {
        String body = "Bạn có lịch tái khám vào ngày mai (" + DATE.format(followUpDate)
                + "). Nếu chưa làm, vui lòng trả lời câu hỏi trước phiên khám trên ứng dụng.";
        return new PatientNotificationEvent(patientId, PatientNotificationEvent.TYPE_APPOINTMENT,
                FOLLOW_UP_REMINDER_TITLE, body, String.valueOf(examId));
    }

    public static PatientNotificationEvent labResults(Long patientId, Long examId, boolean created) {
        String title = created ? "Đã có kết quả cận lâm sàng" : "Kết quả cận lâm sàng được cập nhật";
        String body = created
                ? "Kết quả cận lâm sàng của phiên khám đã có. Mở ứng dụng để xem chi tiết."
                : "Bác sĩ đã cập nhật kết quả cận lâm sàng của phiên khám. Mở ứng dụng để xem chi tiết.";
        return new PatientNotificationEvent(patientId, PatientNotificationEvent.TYPE_LAB_RESULT, title, body,
                String.valueOf(examId));
    }

    public static PatientNotificationEvent prescriptionCreated(Long patientId, Long prescriptionId,
                                                               String medicationsToStopBeforeFollowUp) {
        StringBuilder body = new StringBuilder("Bác sĩ đã kê đơn thuốc mới cho bạn. Mở ứng dụng để xem chi tiết.");
        if (medicationsToStopBeforeFollowUp != null && !medicationsToStopBeforeFollowUp.isBlank()) {
            body.append(" Lưu ý: cần ngừng thuốc trước lần tái khám tới: ")
                    .append(medicationsToStopBeforeFollowUp.trim()).append('.');
        }
        return new PatientNotificationEvent(patientId, PatientNotificationEvent.TYPE_GENERAL, "Đơn thuốc mới",
                body.toString(), String.valueOf(prescriptionId));
    }
}

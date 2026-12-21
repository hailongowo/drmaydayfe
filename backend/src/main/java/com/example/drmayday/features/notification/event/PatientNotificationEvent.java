package com.example.drmayday.features.notification.event;

import java.util.Objects;

/**
 * Asks for one notification in a patient's inbox. Services publish it inside their transaction;
 * {@code PatientNotificationListener} writes it only after that transaction commits.
 *
 * @param patientId   the patient's person id (benhnhan.ma_benh_nhan); the listener finds the account
 * @param type        one of {@link #TYPE_APPOINTMENT}, {@link #TYPE_LAB_RESULT}, {@link #TYPE_GENERAL} (ck_thongbao_loai)
 * @param referenceId what the app opens: exam_id for appointment and lab_result, prescription_id for a prescription
 */
public record PatientNotificationEvent(Long patientId, String type, String title, String body, String referenceId) {

    public static final String TYPE_APPOINTMENT = "appointment";
    public static final String TYPE_LAB_RESULT = "lab_result";
    public static final String TYPE_GENERAL = "general";

    public PatientNotificationEvent {
        Objects.requireNonNull(patientId, "patientId");
        Objects.requireNonNull(type, "type");
        Objects.requireNonNull(title, "title");
        Objects.requireNonNull(body, "body");
    }
}

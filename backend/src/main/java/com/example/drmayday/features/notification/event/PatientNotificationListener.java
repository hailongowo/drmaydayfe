package com.example.drmayday.features.notification.event;

import com.example.drmayday.features.notification.service.PatientNotificationWriter;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Turns {@link PatientNotificationEvent}s into inbox rows once the publishing transaction has
 * committed, so a rolled-back request never notifies anyone. Errors are logged, not rethrown:
 * the request that triggered the event has already succeeded.
 * <p>
 * This is also where a push (FCM) would be sent once the project has Firebase credentials.
 */
@Component
public class PatientNotificationListener {

    private static final Logger log = LoggerFactory.getLogger(PatientNotificationListener.class);

    private final PatientNotificationWriter writer;

    public PatientNotificationListener(PatientNotificationWriter writer) {
        this.writer = writer;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onPatientNotification(PatientNotificationEvent event) {
        try {
            writer.create(event);
        } catch (RuntimeException ex) {
            log.warn("Could not create notification '{}' for patient {}: {}",
                    event.title(), event.patientId(), ex.getMessage());
        }
    }
}

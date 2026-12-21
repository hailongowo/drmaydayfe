package com.example.drmayday.features.notification.service;

import com.example.drmayday.entity.Notification;
import com.example.drmayday.features.notification.event.PatientNotificationEvent;
import com.example.drmayday.repository.NotificationRepository;
import com.example.drmayday.repository.UserAccountRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Writes system notifications into thongbao, each in its own transaction so a failure here
 * never undoes the medical data that triggered it. The patient is looked up by person id;
 * a patient without an account (created by staff, not yet signed up) gets nothing.
 */
@Component
public class PatientNotificationWriter {

    private static final Logger log = LoggerFactory.getLogger(PatientNotificationWriter.class);

    private final NotificationRepository notificationRepository;
    private final UserAccountRepository userAccountRepository;

    public PatientNotificationWriter(NotificationRepository notificationRepository,
                                     UserAccountRepository userAccountRepository) {
        this.notificationRepository = notificationRepository;
        this.userAccountRepository = userAccountRepository;
    }

    /** Creates the notification. Returns false when the patient has no account. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public boolean create(PatientNotificationEvent event) {
        return write(event, false);
    }

    /** Like {@link #create}, but skips it when the same title, type and reference already reached this account. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public boolean createIfAbsent(PatientNotificationEvent event) {
        return write(event, true);
    }

    private boolean write(PatientNotificationEvent event, boolean skipDuplicate) {
        Long accountId = userAccountRepository.findAccountIdByPersonId(event.patientId()).orElse(null);
        if (accountId == null) {
            log.debug("Patient {} has no account; notification '{}' skipped", event.patientId(), event.title());
            return false;
        }
        if (skipDuplicate && notificationRepository.existsByUserIdAndTypeAndReferenceIdAndTitle(
                accountId, event.type(), event.referenceId(), event.title())) {
            return false;
        }
        notificationRepository.save(Notification.builder()
                .userId(accountId)
                .type(event.type())
                .title(event.title())
                .body(event.body())
                .referenceId(event.referenceId())
                .read(false)
                .build());
        return true;
    }
}

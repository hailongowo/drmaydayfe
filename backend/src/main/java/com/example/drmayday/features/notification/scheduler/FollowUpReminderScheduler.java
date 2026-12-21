package com.example.drmayday.features.notification.scheduler;

import com.example.drmayday.features.notification.event.PatientNotificationMessages;
import com.example.drmayday.features.notification.service.PatientNotificationWriter;
import com.example.drmayday.repository.MedicalVisitRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;

/**
 * Once a day, reminds each patient whose follow-up exam is tomorrow. An exam counts only while
 * no later exam exists in its record (the follow-up has not happened yet). Re-running on the
 * same day sends nothing twice. Turn it off with app.notification.follow-up-reminder.enabled=false.
 */
@Component
@ConditionalOnProperty(name = "app.notification.follow-up-reminder.enabled", havingValue = "true", matchIfMissing = true)
public class FollowUpReminderScheduler {

    static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final Logger log = LoggerFactory.getLogger(FollowUpReminderScheduler.class);

    private final MedicalVisitRepository visitRepository;
    private final PatientNotificationWriter writer;
    private final Clock clock;

    public FollowUpReminderScheduler(MedicalVisitRepository visitRepository, PatientNotificationWriter writer,
                                     Clock clock) {
        this.visitRepository = visitRepository;
        this.writer = writer;
        this.clock = clock;
    }

    @Scheduled(cron = "${app.notification.follow-up-reminder.cron:0 0 7 * * *}", zone = "Asia/Ho_Chi_Minh")
    public void remindTomorrowFollowUps() {
        int sent = sendReminders(LocalDate.now(clock.withZone(ZONE)).plusDays(1));
        log.info("Follow-up reminders sent: {}", sent);
    }

    /** Sends the reminders for follow-ups on {@code date}. Returns how many notifications were created. */
    public int sendReminders(LocalDate date) {
        int sent = 0;
        for (MedicalVisitRepository.FollowUpView followUp : visitRepository.findPendingFollowUpsOn(date)) {
            try {
                if (writer.createIfAbsent(PatientNotificationMessages.followUpReminder(
                        followUp.getPatientId(), followUp.getExamId(), followUp.getFollowUpDate()))) {
                    sent++;
                }
            } catch (RuntimeException ex) {
                log.warn("Could not remind patient {} of exam {}: {}",
                        followUp.getPatientId(), followUp.getExamId(), ex.getMessage());
            }
        }
        return sent;
    }
}

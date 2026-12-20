package com.example.drmayday.features.form.service.impl;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.stereotype.Component;

import java.sql.SQLException;
import java.util.Locale;
import java.util.function.Supplier;

/**
 * Row lock helpers shared by the template builder and the answer writer (spec 0010 D13, D23).
 *
 * <p>PostgreSQL has no {@code FOR UPDATE WAIT n}, so Hibernate's lock timeout hint is not enough. Every service
 * method that takes locks calls {@link #startLockTimeout()} first, which sets {@code lock_timeout} for the current
 * transaction only. After any database error Postgres aborts the transaction, so {@link #translate} throws the
 * matching {@link AppException} at once and nothing queries the database again.
 */
@Component
public class FormLockSupport {

    static final String FK_ANSWER_QUESTION = "fk_cautraloi_cauhoimauphieu";
    static final String FK_ANSWER_OPTION = "fk_cautraloi_luachoncauhoi";
    private static final String LOCK_NOT_AVAILABLE = "55P03";
    private static final String DEADLOCK_DETECTED = "40P01";
    private static final int LOCK_TIMEOUT_MS = 5000;

    @PersistenceContext
    private EntityManager entityManager;

    /** Sets {@code lock_timeout} to 5 seconds until the current transaction ends. */
    public void startLockTimeout() {
        setLockTimeout(String.valueOf(LOCK_TIMEOUT_MS));
    }

    /** The {@code lock_timeout} now in force, to put back with {@link #restoreLockTimeout} when only a part of a transaction needs the 5 seconds. */
    public String currentLockTimeout() {
        return (String) entityManager.createNativeQuery("SELECT current_setting('lock_timeout')").getSingleResult();
    }

    /** Puts back a value read with {@link #currentLockTimeout}, for the rest of the current transaction. */
    public void restoreLockTimeout(String previous) {
        setLockTimeout(previous);
    }

    private void setLockTimeout(String value) {
        entityManager.createNativeQuery("SELECT set_config('lock_timeout', :value, true)")
                .setParameter("value", value)
                .getSingleResult();
    }

    /**
     * Takes the whole template lock, released at commit. Parent changes serialize per template, which removes the
     * deadlock between two questions that point at each other and closes the concurrent loop case.
     */
    public void lockTemplate(String templateId) {
        entityManager.createNativeQuery("SELECT 1 FROM (SELECT pg_advisory_xact_lock(hashtext(:templateId))) AS locked")
                .setParameter("templateId", templateId)
                .getResultList();
    }

    /**
     * Runs {@code body} and turns lock failures into 409 {@code TEMPLATE_BUSY}. A foreign key violation on an answer
     * becomes {@code questionRefusal} (the answered question) or {@code OPTION_IN_USE} (the answered choice).
     */
    public <T> T translate(ErrorCode questionRefusal, Supplier<T> body) {
        try {
            return body.get();
        } catch (AppException exception) {
            throw exception;
        } catch (RuntimeException exception) {
            throw mapped(exception, questionRefusal);
        }
    }

    /** Same as {@link #translate} for a body that returns nothing. */
    public void translate(ErrorCode questionRefusal, Runnable body) {
        translate(questionRefusal, () -> {
            body.run();
            return null;
        });
    }

    /**
     * A 409 that carries the Vietnamese message of its code, because the standard message of 409 is the same for every
     * conflict and the client could not tell them apart.
     */
    public static AppException conflict(ErrorCode code) {
        return new AppException(code, code.getMessage());
    }

    private static RuntimeException mapped(RuntimeException exception, ErrorCode questionRefusal) {
        if (exception instanceof PessimisticLockingFailureException || exception instanceof CannotAcquireLockException
                || hasSqlState(exception, LOCK_NOT_AVAILABLE) || hasSqlState(exception, DEADLOCK_DETECTED)) {
            return conflict(ErrorCode.TEMPLATE_BUSY);
        }
        if (exception instanceof DataIntegrityViolationException) {
            if (mentions(exception, FK_ANSWER_QUESTION)) {
                return conflict(questionRefusal);
            }
            if (mentions(exception, FK_ANSWER_OPTION)) {
                return conflict(ErrorCode.OPTION_IN_USE);
            }
        }
        return exception;
    }

    private static boolean hasSqlState(Throwable throwable, String state) {
        for (Throwable cause = throwable; cause != null; cause = cause.getCause() == cause ? null : cause.getCause()) {
            if (cause instanceof SQLException sql && state.equals(sql.getSQLState())) {
                return true;
            }
        }
        return false;
    }

    private static boolean mentions(Throwable throwable, String constraint) {
        for (Throwable cause = throwable; cause != null; cause = cause.getCause() == cause ? null : cause.getCause()) {
            String message = cause.getMessage();
            if (message != null && message.toLowerCase(Locale.ROOT).contains(constraint)) {
                return true;
            }
        }
        return false;
    }
}

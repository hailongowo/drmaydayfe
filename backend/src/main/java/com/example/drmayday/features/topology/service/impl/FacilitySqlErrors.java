package com.example.drmayday.features.topology.service.impl;

import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;

import java.sql.SQLException;

/**
 * Identifies database errors by SQLState. The named room-department constraint also distinguishes
 * relationship conflicts from the legacy branch foreign key.
 */
final class FacilitySqlErrors {

    private static final String UNIQUE_VIOLATION = "23505";
    private static final String FOREIGN_KEY_VIOLATION = "23503";

    private FacilitySqlErrors() {
    }

    static boolean isUniqueViolation(DataIntegrityViolationException ex) {
        return UNIQUE_VIOLATION.equals(sqlState(ex));
    }

    static boolean isForeignKeyViolation(DataIntegrityViolationException ex) {
        return FOREIGN_KEY_VIOLATION.equals(sqlState(ex));
    }

    static boolean violatesConstraint(DataIntegrityViolationException ex, String constraint) {
        return ex.getCause() instanceof ConstraintViolationException violation
                && constraint.equals(violation.getConstraintName());
    }

    private static String sqlState(DataIntegrityViolationException ex) {
        return ex.getMostSpecificCause() instanceof SQLException sqlException
                ? sqlException.getSQLState()
                : null;
    }
}

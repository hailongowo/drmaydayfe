package com.example.drmayday.repository;

import com.example.drmayday.entity.MedicalRecord;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.Optional;

public interface MedicalRecordRepository extends JpaRepository<MedicalRecord, Long> {

    /** Reads the record with a row lock, so writes to one record queue up. Must be the first read of it. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT m FROM MedicalRecord m WHERE m.medicalRecordId = :id")
    Optional<MedicalRecord> findByIdForUpdate(@Param("id") Long id);

    /**
     * Puts the doctor in charge of a record nobody is in charge of; returns 0 when somebody already is.
     * A pending record moves to in_progress with it: pending means that no doctor has taken the record yet.
     */
    @Modifying
    @Query("UPDATE MedicalRecord m SET m.assignedDoctorId = :doctorId, "
            + "m.status = CASE WHEN m.status = 'pending' THEN 'in_progress' ELSE m.status END "
            + "WHERE m.medicalRecordId = :id AND m.assignedDoctorId IS NULL")
    int assignDoctorIfUnassigned(@Param("id") Long id, @Param("doctorId") Long doctorId);

    boolean existsByMedicalRecordIdAndAssignedDoctorId(Long medicalRecordId, Long assignedDoctorId);

    boolean existsByTemplateId(String templateId);

    boolean existsByPatientIdAndStatusNotIn(Long patientId, Collection<String> statuses);

    Optional<MedicalRecord> findFirstByPatientIdAndMedicalRecordTypeAndStatusNotInOrderByMedicalRecordIdDesc(
            Long patientId, String medicalRecordType, Collection<String> statuses);

    Optional<MedicalRecord> findFirstByPatientIdAndStatusNotInOrderByMedicalRecordIdDesc(
            Long patientId, Collection<String> statuses);

    Optional<MedicalRecord> findFirstByPatientIdOrderByMedicalRecordIdDesc(Long patientId);

    @Query("SELECT m FROM MedicalRecord m WHERE " +
           "(:patientId IS NULL OR m.patientId = :patientId) AND " +
           "(:type IS NULL OR m.medicalRecordType = :type) AND " +
           "(:status IS NULL OR m.status = :status) " +
           "ORDER BY m.firstVisitAt DESC NULLS LAST")
    Page<MedicalRecord> findFiltered(@Param("patientId") Long patientId,
                                     @Param("type") String type,
                                     @Param("status") String status,
                                     Pageable pageable);
}

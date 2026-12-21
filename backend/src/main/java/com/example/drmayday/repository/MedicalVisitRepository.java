package com.example.drmayday.repository;

import com.example.drmayday.entity.MedicalVisit;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface MedicalVisitRepository extends JpaRepository<MedicalVisit, Long> {

    boolean existsByMedicalRecordId(Long medicalRecordId);

    @Query("SELECT COALESCE(MAX(v.visitNumber), 0) FROM MedicalVisit v WHERE v.medicalRecordId = :recordId")
    Integer findMaxVisitNumberByMedicalRecordId(@Param("recordId") Long recordId);

    List<MedicalVisit> findByMedicalRecordIdOrderByVisitNumberAsc(Long medicalRecordId);

    Page<MedicalVisit> findByMedicalRecordIdOrderByVisitNumberAsc(Long medicalRecordId, Pageable pageable);

    List<MedicalVisit> findByMedicalRecordIdAndStatusOrderByVisitNumberAsc(Long medicalRecordId, String status);

    Page<MedicalVisit> findByMedicalRecordIdAndStatusOrderByVisitNumberAsc(
            Long medicalRecordId, String status, Pageable pageable);

    Optional<MedicalVisit> findFirstByMedicalRecordIdOrderByVisitDateDescVisitNumberDescMedicalVisitIdDesc(
            Long medicalRecordId);

    @Query("SELECT v.medicalVisitId FROM MedicalVisit v WHERE v.medicalRecordId = :recordId")
    List<Long> findVisitIdsByMedicalRecordId(@Param("recordId") Long recordId);

    boolean existsByMedicalRecordIdAndVisitNumber(Long medicalRecordId, Integer visitNumber);

    boolean existsByMedicalRecordIdAndVisitNumberGreaterThan(Long medicalRecordId, Integer visitNumber);

    @Query("SELECT v FROM MedicalVisit v JOIN v.medicalRecord r " +
           "WHERE r.patientId = :patientId ORDER BY v.visitDate DESC")
    List<MedicalVisit> findByPatientIdOrderByVisitDateDesc(@Param("patientId") Long patientId);

    /** Exams whose follow-up falls on {@code date} and that are still the latest exam of their record. */
    @Query("SELECT v.medicalVisitId AS examId, v.followUpDate AS followUpDate, r.patientId AS patientId "
            + "FROM MedicalVisit v JOIN v.medicalRecord r "
            + "WHERE v.followUpDate = :date AND NOT EXISTS (SELECT 1 FROM MedicalVisit n "
            + "WHERE n.medicalRecordId = v.medicalRecordId AND n.visitNumber > v.visitNumber)")
    List<FollowUpView> findPendingFollowUpsOn(@Param("date") java.time.LocalDate date);

    interface FollowUpView {
        Long getExamId();
        java.time.LocalDate getFollowUpDate();
        Long getPatientId();
    }
}

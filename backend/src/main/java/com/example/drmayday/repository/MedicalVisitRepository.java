package com.example.drmayday.repository;

import com.example.drmayday.entity.MedicalVisit;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface MedicalVisitRepository extends JpaRepository<MedicalVisit, Long> {

    boolean existsByMedicalRecordId(Long medicalRecordId);

    List<MedicalVisit> findByMedicalRecordIdOrderByVisitNumber(Long recordId);

    @Query("select coalesce(max(v.visitNumber), 0) from MedicalVisit v where v.medicalRecordId = :recordId")
    int maxVisitNumber(Long recordId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select v from MedicalVisit v where v.medicalVisitId = :id")
    Optional<MedicalVisit> findForUpdate(Long id);

    @Query("""
            SELECT CASE WHEN COUNT(v) > 0 THEN TRUE ELSE FALSE END
            FROM MedicalVisit v JOIN v.medicalRecord r
            WHERE r.patientId = :patientId AND v.physicianId = :physicianId
            """)
    boolean existsByPatientAndPhysician(@Param("patientId") Long patientId, @Param("physicianId") Long physicianId);

    @Query("SELECT v FROM MedicalVisit v JOIN v.medicalRecord r " +
           "WHERE r.patientId = :patientId ORDER BY v.visitDate DESC")
    List<MedicalVisit> findByPatientIdOrderByVisitDateDesc(@Param("patientId") Long patientId);
}

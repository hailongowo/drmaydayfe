package com.example.drmayday.repository;

import com.example.drmayday.common.util.LikePatternUtils;
import com.example.drmayday.entity.Patient;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface PatientRepository extends JpaRepository<Patient, Long> {
    boolean existsByHisCode(String hisCode);

    boolean existsByHisCodeAndPatientIdNot(String hisCode, Long patientId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Patient p WHERE p.patientId = :patientId")
    Optional<Patient> findByIdForUpdate(@Param("patientId") Long patientId);

    default Page<Patient> searchAdminPatients(String keyword, String occupation, Pageable pageable) {
        String pattern = LikePatternUtils.toLowerContainsPattern(keyword);
        if (pattern == null) {
            return findAdminPatientsWithoutKeyword(occupation, pageable);
        }
        return findAdminPatientsByKeyword(pattern, occupation, pageable);
    }

    @Query(value = """
            SELECT pt FROM Patient pt
            JOIN FETCH pt.person p
            WHERE (:occupation IS NULL OR pt.occupation = :occupation)
            """,
            countQuery = """
            SELECT COUNT(pt) FROM Patient pt
            JOIN pt.person p
            WHERE (:occupation IS NULL OR pt.occupation = :occupation)
            """)
    Page<Patient> findAdminPatientsWithoutKeyword(
            @Param("occupation") String occupation,
            Pageable pageable);

    @Query(value = """
            SELECT pt FROM Patient pt
            JOIN FETCH pt.person p
            WHERE (LOWER(p.fullName) LIKE :keywordPattern ESCAPE '\\'
                OR LOWER(p.phoneNumber) LIKE :keywordPattern ESCAPE '\\'
                OR LOWER(COALESCE(pt.hisCode, '')) LIKE :keywordPattern ESCAPE '\\')
              AND (:occupation IS NULL OR pt.occupation = :occupation)
            """,
            countQuery = """
            SELECT COUNT(pt) FROM Patient pt
            JOIN pt.person p
            WHERE (LOWER(p.fullName) LIKE :keywordPattern ESCAPE '\\'
                OR LOWER(p.phoneNumber) LIKE :keywordPattern ESCAPE '\\'
                OR LOWER(COALESCE(pt.hisCode, '')) LIKE :keywordPattern ESCAPE '\\')
              AND (:occupation IS NULL OR pt.occupation = :occupation)
            """)
    Page<Patient> findAdminPatientsByKeyword(
            @Param("keywordPattern") String keywordPattern,
            @Param("occupation") String occupation,
            Pageable pageable);
}

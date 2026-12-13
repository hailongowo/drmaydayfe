package com.example.drmayday.repository;

import com.example.drmayday.entity.RedFlagScreening;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface RedFlagScreeningRepository extends JpaRepository<RedFlagScreening, Long> {

    Optional<RedFlagScreening> findByApplicationSessionId(UUID applicationSessionId);

    @Query("""
            SELECT s FROM RedFlagScreening s
            WHERE (:patientId IS NULL OR s.patientId = :patientId)
              AND (:hasAnaphylaxisRisk IS NULL OR s.hasAnaphylaxisRisk = :hasAnaphylaxisRisk)
            ORDER BY s.completedAt DESC, s.screeningId DESC
            """)
    List<RedFlagScreening> searchScreenings(
            @Param("patientId") Long patientId,
            @Param("hasAnaphylaxisRisk") Boolean hasAnaphylaxisRisk);
}

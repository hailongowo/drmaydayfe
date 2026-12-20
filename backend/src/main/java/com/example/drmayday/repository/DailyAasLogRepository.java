package com.example.drmayday.repository;

import com.example.drmayday.entity.DailyAasLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface DailyAasLogRepository extends JpaRepository<DailyAasLog, Long> {

    boolean existsByPatientIdAndTrackingDate(Long patientId, LocalDate trackingDate);

    @Query("SELECT d FROM DailyAasLog d WHERE d.patientId = :patientId "
            + "AND (CAST(:fromDate AS LocalDate) IS NULL OR d.trackingDate >= :fromDate) "
            + "AND (CAST(:toDate AS LocalDate) IS NULL OR d.trackingDate <= :toDate) "
            + "ORDER BY d.trackingDate DESC, d.dailyAasLogId DESC")
    List<DailyAasLog> findByPatientIdFiltered(@Param("patientId") Long patientId,
                                              @Param("fromDate") LocalDate fromDate,
                                              @Param("toDate") LocalDate toDate);
}

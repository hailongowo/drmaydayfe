package com.example.drmayday.repository;

import com.example.drmayday.entity.PreVisitReport;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface PreVisitReportRepository extends JpaRepository<PreVisitReport, Long> {

    Optional<PreVisitReport> findByMedicalVisitId(Long medicalVisitId);
}

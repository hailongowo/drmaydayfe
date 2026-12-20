package com.example.drmayday.repository;

import com.example.drmayday.entity.DiseaseActivityAssessment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface DiseaseActivityAssessmentRepository extends JpaRepository<DiseaseActivityAssessment, Long> {

    Optional<DiseaseActivityAssessment> findFirstByChronicVisitIdOrderByAssessedAtDescDiseaseActivityAssessmentIdDesc(
            Long chronicVisitId);

    List<DiseaseActivityAssessment> findByChronicVisitIdInOrderByAssessedAtDescDiseaseActivityAssessmentIdDesc(
            Collection<Long> chronicVisitIds);
}

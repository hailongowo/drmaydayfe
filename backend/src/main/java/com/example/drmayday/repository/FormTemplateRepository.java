package com.example.drmayday.repository;

import com.example.drmayday.entity.FormTemplate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface FormTemplateRepository extends JpaRepository<FormTemplate, String> {

    @Query("SELECT t FROM FormTemplate t WHERE (:active IS NULL OR t.active = :active)")
    Page<FormTemplate> findFiltered(@Param("active") Boolean active, Pageable pageable);
}

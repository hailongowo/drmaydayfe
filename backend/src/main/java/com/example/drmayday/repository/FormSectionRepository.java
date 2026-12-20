package com.example.drmayday.repository;

import com.example.drmayday.entity.FormSection;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface FormSectionRepository extends JpaRepository<FormSection, Long> {
    List<FormSection> findByTemplateId(String templateId);

    /** Locks the section row {@code FOR UPDATE} (edit or delete). Always the first touch of the row in a transaction. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from FormSection s where s.sectionId = :id")
    Optional<FormSection> lockForUpdate(@Param("id") Long id);

    /** Locks the section row {@code FOR SHARE}, so a question can't be added to a section being deleted. */
    @Lock(LockModeType.PESSIMISTIC_READ)
    @Query("select s from FormSection s where s.sectionId = :id")
    Optional<FormSection> lockForShare(@Param("id") Long id);

    /** The template of a section as a plain value, so no entity is loaded before the section is locked. */
    @Query("select s.templateId from FormSection s where s.sectionId = :id")
    Optional<String> findTemplateIdBySectionId(@Param("id") Long id);
}

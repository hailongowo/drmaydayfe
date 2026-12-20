package com.example.drmayday.repository;

import com.example.drmayday.entity.FormQuestion;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface FormQuestionRepository extends JpaRepository<FormQuestion, String> {
    List<FormQuestion> findBySectionIdIn(Collection<Long> sectionIds);

    /** Locks the question row {@code FOR UPDATE} (edit or delete). Always the first touch of the row. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select q from FormQuestion q where q.questionId = :id")
    Optional<FormQuestion> lockForUpdate(@Param("id") String id);

    /** Locks one question {@code FOR SHARE}, used for a new parent. */
    @Lock(LockModeType.PESSIMISTIC_READ)
    @Query("select q from FormQuestion q where q.questionId = :id")
    Optional<FormQuestion> lockForShare(@Param("id") String id);

    /** Locks the given questions {@code FOR SHARE} in id order, used by answer writes. Missing ids are skipped. */
    @Lock(LockModeType.PESSIMISTIC_READ)
    @Query("select q from FormQuestion q where q.questionId in :ids order by q.questionId")
    List<FormQuestion> lockAllForShare(@Param("ids") Collection<String> ids);

    /** Locks every question of a section {@code FOR UPDATE} in id order. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select q from FormQuestion q where q.sectionId = :sectionId order by q.questionId")
    List<FormQuestion> lockBySectionForUpdate(@Param("sectionId") Long sectionId);

    /** The child with the lowest id whose parent is in {@code parentIds}, for the message of a refusal. */
    Optional<FormQuestion> findFirstByParentQuestionIdInOrderByQuestionIdAsc(Collection<String> parentIds);

    /** The child with the lowest id whose parent is in {@code parentIds} and that lives outside the section. */
    Optional<FormQuestion> findFirstByParentQuestionIdInAndSectionIdNotOrderByQuestionIdAsc(
            Collection<String> parentIds, Long sectionId);

    /**
     * The template of a question, read as a plain value so no entity is loaded before the question is locked.
     * Empty when the question doesn't exist.
     */
    @Query("select s.templateId from FormQuestion q, FormSection s where q.sectionId = s.sectionId and q.questionId = :id")
    Optional<String> findTemplateIdByQuestionId(@Param("id") String id);
}

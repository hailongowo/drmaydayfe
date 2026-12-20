package com.example.drmayday.repository;

import com.example.drmayday.entity.QuestionOption;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface QuestionOptionRepository extends JpaRepository<QuestionOption, Long> {
    List<QuestionOption> findByQuestionIdIn(Collection<String> questionIds);

    /** Choices of one question. Read only after the question row is locked. */
    List<QuestionOption> findByQuestionId(String questionId);
}

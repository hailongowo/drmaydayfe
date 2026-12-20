package com.example.drmayday.repository;

import com.example.drmayday.entity.AnswerImage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface AnswerImageRepository extends JpaRepository<AnswerImage, Long> {

    interface AnswerImageWithAttachment {
        Long getAnswerImageId();
        String getOptionValue();
        Long getAttachmentId();
        String getStoragePath();
        String getUrl();
        String getOriginalFileName();
    }

    boolean existsByAnswerIdAndAttachmentId(Long answerId, Long attachmentId);

    boolean existsByAttachmentId(Long attachmentId);

    List<AnswerImage> findByAnswerIdOrderByCreatedAtAscAnswerImageIdAsc(Long answerId);

    @Query("""
            SELECT ai.answerImageId AS answerImageId,
                   ai.optionValue AS optionValue,
                   att.attachmentId AS attachmentId,
                   att.storagePath AS storagePath,
                   att.url AS url,
                   att.originalFileName AS originalFileName
            FROM AnswerImage ai
            JOIN Attachment att ON ai.attachmentId = att.attachmentId
            WHERE ai.answerId = :answerId
            ORDER BY ai.createdAt ASC, ai.answerImageId ASC
            """)
    List<AnswerImageWithAttachment> findWithAttachmentByAnswerIdOrderByCreatedAtAsc(@Param("answerId") Long answerId);
}

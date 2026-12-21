package com.example.drmayday.repository;

import com.example.drmayday.entity.Notification;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.OffsetDateTime;
import java.util.Optional;

public interface NotificationRepository extends JpaRepository<Notification, Long> {

    Page<Notification> findByUserIdOrderByCreatedAtDescIdDesc(Long userId, Pageable pageable);

    Optional<Notification> findByIdAndUserId(Long id, Long userId);

    boolean existsByUserId(Long userId);

    boolean existsByUserIdAndTypeAndReferenceIdAndTitle(Long userId, String type, String referenceId, String title);

    /** Marks one unread row of the owner as read. Returns 0 when it is missing, not theirs, or already read. */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE Notification n SET n.read = true, n.readAt = :now, n.updatedAt = :now "
            + "WHERE n.id = :id AND n.userId = :userId AND n.read = false")
    int markRead(@Param("id") Long id, @Param("userId") Long userId, @Param("now") OffsetDateTime now);

    /** Hard deletes one row of the owner. Returns the number of deleted rows (0 means not found). */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("DELETE FROM Notification n WHERE n.id = :id AND n.userId = :userId")
    int deleteOwned(@Param("id") Long id, @Param("userId") Long userId);
}

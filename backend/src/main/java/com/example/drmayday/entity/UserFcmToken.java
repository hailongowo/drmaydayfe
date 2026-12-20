package com.example.drmayday.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.Generated;
import org.hibernate.generator.EventType;

import java.time.OffsetDateTime;

/** FCM device token (tokenthietbi). Written by the atomic upsert in the notification service. */
@Entity
@Table(name = "tokenthietbi")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UserFcmToken {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "ma_token", nullable = false) private Long id;
    @Column(name = "ma_tai_khoan", nullable = false) private Long userId;
    @Column(name = "fcm_token", nullable = false, length = 512) private String fcmToken;
    @Column(name = "loai_thiet_bi", nullable = false, length = 10) private String deviceType;

    @Generated(event = EventType.INSERT)
    @Column(name = "thoi_diem_tao", insertable = false, updatable = false) private OffsetDateTime createdAt;
    @Generated(event = EventType.INSERT)
    @Column(name = "thoi_diem_cap_nhat", insertable = false) private OffsetDateTime updatedAt;
}

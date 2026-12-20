package com.example.drmayday.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.Generated;
import org.hibernate.generator.EventType;

import java.time.OffsetDateTime;

/** A notification in one account's inbox (thongbao). */
@Entity
@Table(name = "thongbao")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Notification {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "ma_thong_bao", nullable = false) private Long id;
    @Column(name = "ma_tai_khoan", nullable = false) private Long userId;
    @Column(name = "tieu_de", nullable = false) private String title;
    @Column(name = "noi_dung", nullable = false, columnDefinition = "text") private String body;
    @Column(name = "loai", nullable = false, length = 50) private String type;
    @Column(name = "anh_dai_dien", length = 500) private String avatar;
    @Column(name = "ma_tham_chieu", length = 100) private String referenceId;
    @Column(name = "da_doc", nullable = false) private boolean read;
    @Column(name = "thoi_diem_doc") private OffsetDateTime readAt;

    @Generated(event = EventType.INSERT)
    @Column(name = "thoi_diem_tao", insertable = false, updatable = false) private OffsetDateTime createdAt;
    @Generated(event = EventType.INSERT)
    @Column(name = "thoi_diem_cap_nhat", insertable = false) private OffsetDateTime updatedAt;
}

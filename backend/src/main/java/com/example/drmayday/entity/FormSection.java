package com.example.drmayday.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.Generated;
import org.hibernate.generator.EventType;

import java.time.OffsetDateTime;

/** Section of a form template (phanmauphieu). */
@Entity
@Table(name = "phanmauphieu")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class FormSection {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "ma_phan", nullable = false) private Long sectionId;
    @Column(name = "ma_mau_phieu", nullable = false, length = 100) private String templateId;
    @Column(name = "tieu_de", nullable = false, length = 255) private String title;
    @Column(name = "thu_tu", nullable = true) private Integer displayOrder;
    @Column(name = "bat_buoc", nullable = false) @Builder.Default private Boolean required = false;
    /** One of patient, doctor, both. */
    @Column(name = "nguoi_dien", nullable = false, length = 20) @Builder.Default private String filledBy = "both";

    @Generated(event = {EventType.INSERT, EventType.UPDATE})
    @Column(name = "thoi_diem_tao", insertable = false, updatable = false) private OffsetDateTime createdAt;
    @Generated(event = {EventType.INSERT, EventType.UPDATE})
    @Column(name = "thoi_diem_cap_nhat", insertable = false, updatable = false) private OffsetDateTime updatedAt;
}

package com.example.drmayday.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.Generated;
import org.hibernate.generator.EventType;
import org.springframework.data.domain.Persistable;

import java.time.OffsetDateTime;

/** Dynamic exam form template (mauphieukham). The string id is chosen by the admin, so it implements Persistable. */
@Entity
@Table(name = "mauphieukham")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class FormTemplate implements Persistable<String> {
    @Id
    @Column(name = "ma_mau_phieu", nullable = false, length = 100) private String templateId;
    @Column(name = "ten_mau_phieu", nullable = false, length = 255) private String name;
    @Column(name = "mo_ta") private String description;
    @Column(name = "phien_ban", nullable = false, length = 50) @Builder.Default private String version = "1.0";
    @Column(name = "dang_hoat_dong", nullable = false) @Builder.Default private Boolean active = true;

    @Generated(event = {EventType.INSERT, EventType.UPDATE})
    @Column(name = "thoi_diem_tao", insertable = false, updatable = false) private OffsetDateTime createdAt;
    @Generated(event = {EventType.INSERT, EventType.UPDATE})
    @Column(name = "thoi_diem_cap_nhat", insertable = false, updatable = false) private OffsetDateTime updatedAt;

    @Transient
    @Builder.Default
    private boolean newEntity = true;

    @Override
    public boolean isNew() {
        return newEntity;
    }

    @PostLoad
    @PostPersist
    void markNotNew() {
        this.newEntity = false;
    }

    @Override
    public String getId() {
        return templateId;
    }
}

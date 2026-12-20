package com.example.drmayday.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.Generated;
import org.hibernate.generator.EventType;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import org.springframework.data.domain.Persistable;
import tools.jackson.databind.JsonNode;

import java.time.OffsetDateTime;

/** Question of a form section (cauhoimauphieu). The string id is chosen by the admin, so it implements Persistable. */
@Entity
@Table(name = "cauhoimauphieu")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class FormQuestion implements Persistable<String> {
    @Id
    @Column(name = "ma_cau_hoi", nullable = false, length = 50) private String questionId;
    @Column(name = "ma_phan", nullable = false) private Long sectionId;
    @Column(name = "noi_dung", nullable = false) private String content;
    @Column(name = "loai_cau_hoi", nullable = false, length = 50) private String questionType;
    @Column(name = "goi_y_nhap", length = 255) private String placeholder;
    @Column(name = "thu_tu") private Integer displayOrder;
    @Column(name = "bat_buoc", nullable = false) @Builder.Default private Boolean required = false;
    @Column(name = "ma_cau_hoi_cha", length = 50) private String parentQuestionId;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "dieu_kien_hien_thi", columnDefinition = "jsonb") private JsonNode displayCondition;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "quy_tac_dieu_kien", columnDefinition = "jsonb") private JsonNode conditionRule;
    @Column(name = "ban_nhap_tra_loi", length = 255) private String draftAnswer;
    @Column(name = "van_ban_tro_giup") private String helpText;
    @Column(name = "cho_phep_anh", nullable = false) @Builder.Default private Boolean allowPhoto = false;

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
        return questionId;
    }
}

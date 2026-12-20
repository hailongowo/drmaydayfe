package com.example.drmayday.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.Generated;
import org.hibernate.generator.EventType;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import tools.jackson.databind.JsonNode;

import java.time.OffsetDateTime;

/** One answer per (record, question) (cautraloi). {@code answeredByAccountId} is the account id, not a person id. */
@Entity
@Table(name = "cautraloi")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class FormAnswer {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "ma_cau_tra_loi", nullable = false) private Long answerId;
    @Column(name = "ma_ho_so", nullable = false) private Long medicalRecordId;
    @Column(name = "ma_cau_hoi", nullable = false, length = 50) private String questionId;
    @Column(name = "ma_lua_chon") private Long optionId;
    @Column(name = "noi_dung_tra_loi") private String answerText;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "gia_tri_tra_loi", columnDefinition = "jsonb") private JsonNode answerValue;
    @Column(name = "ma_nguoi_tra_loi") private Long answeredByAccountId;

    @Generated(event = {EventType.INSERT, EventType.UPDATE})
    @Column(name = "thoi_diem_tao", insertable = false, updatable = false) private OffsetDateTime createdAt;
    @Generated(event = {EventType.INSERT, EventType.UPDATE})
    @Column(name = "thoi_diem_cap_nhat", insertable = false, updatable = false) private OffsetDateTime updatedAt;
}
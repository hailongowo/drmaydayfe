package com.example.drmayday.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.Generated;
import org.hibernate.generator.EventType;

import java.time.OffsetDateTime;

/** Link between an answer and an attachment (anhcautraloi). */
@Entity
@Table(name = "anhcautraloi")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AnswerImage {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "ma_anh_cau_tra_loi", nullable = false) private Long answerImageId;
    @Column(name = "ma_cau_tra_loi", nullable = false) private Long answerId;
    @Column(name = "ma_tep_dinh_kem", nullable = false) private Long attachmentId;
    /** Option value the image belongs to, when a checkbox option asks for an upload. */
    @Column(name = "gia_tri_lua_chon", length = 255) private String optionValue;

    @Generated(event = {EventType.INSERT, EventType.UPDATE})
    @Column(name = "thoi_diem_tao", insertable = false, updatable = false) private OffsetDateTime createdAt;
    @Generated(event = {EventType.INSERT, EventType.UPDATE})
    @Column(name = "thoi_diem_cap_nhat", insertable = false, updatable = false) private OffsetDateTime updatedAt;
}
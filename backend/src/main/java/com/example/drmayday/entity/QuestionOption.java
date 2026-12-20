package com.example.drmayday.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.Generated;
import org.hibernate.generator.EventType;

import java.time.OffsetDateTime;

/** Answer option of a radio or checkbox question (luachoncauhoi). */
@Entity
@Table(name = "luachoncauhoi")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class QuestionOption {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "ma_lua_chon", nullable = false) private Long optionId;
    @Column(name = "ma_cau_hoi", nullable = false, length = 50) private String questionId;
    @Column(name = "noi_dung_lua_chon", nullable = false, length = 255) private String label;
    @Column(name = "gia_tri_lua_chon", nullable = false, length = 50) private String value;
    @Column(name = "thu_tu") private Integer displayOrder;
    @Column(name = "cho_nhap_them", nullable = false) @Builder.Default private Boolean allowExtraText = false;
    @Column(name = "yeu_cau_tai_anh", nullable = false) @Builder.Default private Boolean requiresPhoto = false;
    @Column(name = "nhan_tai_anh", length = 255) private String photoLabel;

    @Generated(event = {EventType.INSERT, EventType.UPDATE})
    @Column(name = "thoi_diem_tao", insertable = false, updatable = false) private OffsetDateTime createdAt;
    @Generated(event = {EventType.INSERT, EventType.UPDATE})
    @Column(name = "thoi_diem_cap_nhat", insertable = false, updatable = false) private OffsetDateTime updatedAt;
}

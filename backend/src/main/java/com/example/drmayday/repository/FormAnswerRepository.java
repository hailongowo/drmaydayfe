package com.example.drmayday.repository;

import com.example.drmayday.entity.FormAnswer;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface FormAnswerRepository extends JpaRepository<FormAnswer, Long> {

    /** Used when deleting a medical record; fk_cautraloi_hosobenhan also cascades. */
    void deleteByMedicalRecordId(Long medicalRecordId);

    List<FormAnswer> findByMedicalRecordIdOrderByAnswerIdAsc(Long medicalRecordId);

    List<FormAnswer> findByMedicalRecordIdAndQuestionIdIn(Long medicalRecordId, Collection<String> questionIds);

    /** True when any record, in any status, has an answer to the question. */
    boolean existsByQuestionId(String questionId);

    /** True when any record has an answer to one of the questions. */
    boolean existsByQuestionIdIn(Collection<String> questionIds);

    /**
     * Ids of the choices of one question that an answer uses, lowest first: a radio answer that points at the choice,
     * a checkbox answer whose JSON array holds its value, or an answer image that stores its value.
     * The cast is needed because Postgres can't infer the type of an untyped parameter, and the {@code ?}
     * operator is avoided because it clashes with JDBC placeholders.
     */
    @Query(value = """
            SELECT o.ma_lua_chon FROM luachoncauhoi o
            WHERE o.ma_cau_hoi = :questionId
              AND (EXISTS (SELECT 1 FROM cautraloi a
                           WHERE a.ma_cau_hoi = o.ma_cau_hoi AND a.ma_lua_chon = o.ma_lua_chon)
                OR EXISTS (SELECT 1 FROM cautraloi a
                           WHERE a.ma_cau_hoi = o.ma_cau_hoi
                             AND jsonb_typeof(a.gia_tri_tra_loi) = 'array'
                             AND a.gia_tri_tra_loi @> jsonb_build_array(CAST(o.gia_tri_lua_chon AS text)))
                OR EXISTS (SELECT 1 FROM anhcautraloi i JOIN cautraloi a ON a.ma_cau_tra_loi = i.ma_cau_tra_loi
                           WHERE a.ma_cau_hoi = o.ma_cau_hoi AND i.gia_tri_lua_chon = o.gia_tri_lua_chon))
            ORDER BY o.ma_lua_chon
            """, nativeQuery = true)
    List<Long> findUsedOptionIds(@Param("questionId") String questionId);
}
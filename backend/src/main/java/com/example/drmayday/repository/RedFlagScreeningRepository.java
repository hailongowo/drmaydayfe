package com.example.drmayday.repository;

import com.example.drmayday.entity.RedFlagScreening;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

public interface RedFlagScreeningRepository extends JpaRepository<RedFlagScreening, Long> {
    Optional<RedFlagScreening> findByApplicationSessionId(UUID applicationSessionId);

    @Modifying
    @Query(value = """
            INSERT INTO sanglocbaodongdo (
                ma_phien_ung_dung, phien_ban_bo_cau_hoi, co_kho_tho_kho_khe_nghen_hong,
                co_chong_mat_tuc_nguc_sap_ngat, co_sung_moi_luoi_co_hong, co_dau_bung_non_lien_tuc
            ) VALUES (:sessionId, :version, :breathing, :dizziness, :swelling, :abdominal)
            ON CONFLICT (ma_phien_ung_dung) DO NOTHING
            """, nativeQuery = true)
    void insertAnonymous(@Param("sessionId") UUID sessionId, @Param("version") String version,
                         @Param("breathing") boolean breathing, @Param("dizziness") boolean dizziness,
                         @Param("swelling") boolean swelling, @Param("abdominal") boolean abdominal);
}

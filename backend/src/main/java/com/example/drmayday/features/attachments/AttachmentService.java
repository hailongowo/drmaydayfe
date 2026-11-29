package com.example.drmayday.features.attachments;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.SecurityUtils;
import com.example.drmayday.entity.Attachment;
import com.example.drmayday.repository.AttachmentRepository;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.UserAccountRepository;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
@Transactional
@RequiredArgsConstructor
public class AttachmentService {
    private static final long MAX_BYTES = 10L * 1024 * 1024;
    private final AttachmentRepository attachments;
    private final MedicalRecordRepository records;
    private final UserAccountRepository accounts;
    private final JdbcClient jdbc;

    public record Metadata(
            @JsonProperty("attachment_id") String id, @JsonProperty("record_id") String recordId,
            @JsonProperty("ten_tep_goc") String fileName, @JsonProperty("duong_dan_url") String url,
            @JsonProperty("dinh_dang_tep") String mediaType, @JsonProperty("loai_phuong_tien") String type,
            @JsonProperty("dung_luong_byte") Long size, @JsonProperty("phan_loai_muc_dich") String purpose,
            @JsonProperty("mo_ta_tep") String description, @JsonProperty("thoi_diem_tao") OffsetDateTime createdAt) {}
    public record ImageLink(String id, @JsonProperty("answer_id") String answerId,
                            @JsonProperty("attachment_id") String attachmentId,
                            @JsonProperty("option_value") String optionValue) {}
    public record Content(String mime, byte[] bytes) {}

    public Metadata upload(Long recordId, MultipartFile file, String purpose, String description) {
        requireRecord(recordId, true);
        if (file.isEmpty()) throw new AppException(ErrorCode.IMAGE_FILE_REQUIRED);
        if (file.getSize() > MAX_BYTES) throw new AppException(ErrorCode.IMAGE_FILE_TOO_LARGE);
        byte[] data;
        try {
            data = file.getBytes();
        } catch (IOException ex) {
            throw new AppException(ErrorCode.IMAGE_FILE_REQUIRED);
        }
        String mime = imageType(data);
        String filename = file.getOriginalFilename();
        if (filename == null || filename.isBlank()) filename = "image";
        filename = filename.replace('\\', '/');
        filename = filename.substring(filename.lastIndexOf('/') + 1).strip();
        if (filename.isEmpty() || filename.length() > 255 || filename.chars().anyMatch(Character::isISOControl)
                || (purpose != null && purpose.length() > 100)) throw invalid();
        OffsetDateTime now = OffsetDateTime.now();
        var stored = attachments.saveAndFlush(Attachment.builder().medicalRecordId(recordId)
                .accountId(SecurityUtils.getCurrentUserId()).originalFileName(filename)
                .storagePath("database:" + UUID.randomUUID()).fileFormat(mime).mediaType("IMAGE")
                .sizeBytes((long) data.length).purposeCategory(purpose).fileDescription(description)
                .createdAt(now).updatedAt(now).build());
        jdbc.sql("INSERT INTO attachment_content(attachment_id,content) VALUES (?,?)")
                .params(stored.getAttachmentId(), data).update();
        stored.setUrl("/api/v1/attachments/" + stored.getAttachmentId() + "/content");
        return metadata(stored);
    }

    @Transactional(readOnly = true)
    public List<Metadata> list(Long recordId) {
        requireRecord(recordId, false);
        return attachments.findByMedicalRecordIdOrderByAttachmentIdDesc(recordId).stream()
                .map(AttachmentService::metadata).toList();
    }

    @Transactional(readOnly = true)
    public Content content(Long id) {
        var attachment = getAttachment(id);
        requireRecord(attachment.getMedicalRecordId(), false);
        byte[] data = jdbc.sql("SELECT content FROM attachment_content WHERE attachment_id=?").param(id)
                .query((rs, row) -> rs.getBytes(1)).optional().orElseThrow(AttachmentService::missing);
        return new Content(attachment.getFileFormat(), data);
    }

    public void delete(Long id) {
        var attachment = getAttachment(id);
        requireRecord(attachment.getMedicalRecordId(), true);
        try {
            attachments.delete(attachment);
            attachments.flush();
        } catch (DataIntegrityViolationException ex) {
            throw new AppException(ErrorCode.ATTACHMENT_IN_USE);
        }
    }

    public ImageLink link(Long answerId, Long attachmentId, String optionValue) {
        Long recordId = answerRecord(answerId);
        requireRecord(recordId, true);
        if (!recordId.equals(getAttachment(attachmentId).getMedicalRecordId())) throw forbidden();
        if (optionValue == null || optionValue.isBlank() || optionValue.length() > 500) throw invalid();
        Long id = jdbc.sql("""
                INSERT INTO answer_image_link(answer_id,attachment_id,option_value) VALUES (?,?,?)
                ON CONFLICT(answer_id,attachment_id,option_value) DO UPDATE SET option_value=excluded.option_value
                RETURNING id
                """).params(answerId, attachmentId, optionValue).query(Long.class).single();
        return new ImageLink(id.toString(), answerId.toString(), attachmentId.toString(), optionValue);
    }

    @Transactional(readOnly = true)
    public List<ImageLink> links(Long answerId) {
        requireRecord(answerRecord(answerId), false);
        return jdbc.sql("SELECT id,attachment_id,option_value FROM answer_image_link WHERE answer_id=? ORDER BY id")
                .param(answerId).query((rs, row) -> new ImageLink(rs.getString(1), answerId.toString(),
                        rs.getString(2), rs.getString(3))).list();
    }

    public void unlink(Long id) {
        Long recordId = jdbc.sql("""
                SELECT a.record_id FROM dynamic_form_answer a JOIN answer_image_link i ON i.answer_id=a.id WHERE i.id=?
                """).param(id).query(Long.class).optional().orElseThrow(AttachmentService::missing);
        requireRecord(recordId, true);
        if (jdbc.sql("DELETE FROM answer_image_link WHERE id=?").param(id).update() == 0) throw missing();
    }

    private Long answerRecord(Long answerId) {
        return jdbc.sql("SELECT record_id FROM dynamic_form_answer WHERE id=?").param(answerId)
                .query(Long.class).optional().orElseThrow(AttachmentService::missing);
    }

    private Attachment getAttachment(Long id) { return attachments.findById(id).orElseThrow(AttachmentService::missing); }

    private void requireRecord(Long recordId, boolean write) {
        String role = SecurityUtils.getCurrentUser().getRoleName();
        if (!Set.of("admin", "bac_si", "benh_nhan").contains(role)) throw forbidden();
        var record = (write ? records.findForUpdate(recordId) : records.findById(recordId))
                .orElseThrow(() -> new AppException(ErrorCode.MEDICAL_RECORD_NOT_FOUND));
        Long user = SecurityUtils.getCurrentUserId();
        if ("benh_nhan".equals(role) && accounts.findActivePersonId(user).filter(record.getPatientId()::equals).isEmpty()) {
            throw forbidden();
        }
        if ("bac_si".equals(role) && !user.equals(record.getAssignedDoctorId())) {
            throw forbidden();
        }
    }

    private static Metadata metadata(Attachment a) {
        return new Metadata(a.getAttachmentId().toString(), a.getMedicalRecordId().toString(), a.getOriginalFileName(),
                a.getUrl(), a.getFileFormat(), a.getMediaType(), a.getSizeBytes(), a.getPurposeCategory(),
                a.getFileDescription(), a.getCreatedAt());
    }

    private static String imageType(byte[] data) {
        if (data.length >= 12) {
            if ((data[0] & 255) == 255 && (data[1] & 255) == 216 && (data[2] & 255) == 255) return "image/jpeg";
            if ((data[0] & 255) == 137 && ascii(data, 1, 7).equals("PNG\r\n\u001a\n")) return "image/png";
            if (ascii(data, 0, 4).equals("RIFF") && ascii(data, 8, 4).equals("WEBP")) return "image/webp";
            if (Set.of("GIF87a", "GIF89a").contains(ascii(data, 0, 6))) return "image/gif";
            if ("ftyp".equals(ascii(data, 4, 4)) && Set.of("heic", "heix", "mif1").contains(ascii(data, 8, 4))) {
                return "image/heic";
            }
        }
        throw new AppException(ErrorCode.IMAGE_FILE_REQUIRED);
    }

    private static String ascii(byte[] data, int offset, int length) {
        return new String(data, offset, length, StandardCharsets.US_ASCII);
    }

    private static AppException invalid() { return new AppException(ErrorCode.INVALID_PARAMETER_VALUE); }
    private static AppException forbidden() { return new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA); }
    private static AppException missing() { return new AppException(ErrorCode.ATTACHMENT_NOT_FOUND); }
}

package com.example.drmayday.features.form;

import com.example.drmayday.entity.*;
import com.example.drmayday.repository.*;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.*;
import org.postgresql.util.PSQLException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Schema rules of the dynamic form tables (spec 0007) and the entity mapping on top of them.
 * Every test is transactional, so nothing is left behind. Each expected failure runs between a
 * savepoint and a rollback to it, because one failed statement aborts the whole PostgreSQL transaction.
 */
@SpringBootTest
@Transactional
class DynamicFormSchemaIntegrationTest {

    private static final String FK = "23503";
    private static final String UNIQUE = "23505";
    private static final String CHECK = "23514";

    @Autowired JdbcTemplate jdbc;
    @Autowired EntityManager em;
    @Autowired FormTemplateRepository templates;
    @Autowired FormSectionRepository sections;
    @Autowired FormQuestionRepository questions;
    @Autowired QuestionOptionRepository options;
    @Autowired FormAnswerRepository answers;
    @Autowired AnswerImageRepository answerImages;
    @Autowired MedicalRecordRepository records;

    private final ObjectMapper json = new ObjectMapper();

    private long personId;
    private long recordId;
    private long accountId;
    private long attachmentId;
    private String templateId;
    private long section1;
    private long section2;
    private String parentQ;
    private String childQ;
    private String radioQ;
    private long optionYes;
    private long optionNo;

    @BeforeEach
    void fixtures() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String phone = "09" + String.format("%08d", ThreadLocalRandom.current().nextInt(100_000_000));
        personId = id("INSERT INTO nguoi (ho_ten, so_dien_thoai) VALUES ('Test Form', ?) RETURNING ma_nguoi", phone);
        jdbc.update("INSERT INTO benhnhan (ma_benh_nhan) VALUES (?)", personId);
        recordId = id("INSERT INTO hosobenhan (ma_benh_nhan, loai_benh_an) VALUES (?, 'MAN') RETURNING ma_ho_so", personId);
        accountId = id("INSERT INTO taikhoan (ma_nguoi, ma_vai_tro, ten_dang_nhap, mat_khau_ma_hoa) "
                + "VALUES (?, (SELECT min(ma_vai_tro) FROM vaitro), ?, 'x') RETURNING ma_tai_khoan", personId, "form_" + suffix);
        attachmentId = id("INSERT INTO tepdinhkem (ma_ho_so, ten_tep_goc, duong_dan_luu_tru) "
                + "VALUES (?, 'a.jpg', ?) RETURNING ma_tep_dinh_kem", recordId, "form/" + suffix + ".jpg");

        templateId = "T_" + suffix;
        jdbc.update("INSERT INTO mauphieukham (ma_mau_phieu, ten_mau_phieu) VALUES (?, 'Mau test')", templateId);
        section1 = section(templateId, "Phan 1");
        section2 = section(templateId, "Phan 2");
        parentQ = "P_" + suffix;
        childQ = "C_" + suffix;
        radioQ = "R_" + suffix;
        question(parentQ, section1, "text", null);
        question(childQ, section1, "text", parentQ);
        question(radioQ, section2, "radio", null);
        optionYes = option(radioQ, "YES");
        optionNo = option(radioQ, "NO");
    }

    private long id(String sql, Object... args) {
        return jdbc.queryForObject(sql, Long.class, args);
    }

    private long section(String template, String title) {
        return id("INSERT INTO phanmauphieu (ma_mau_phieu, tieu_de, thu_tu) VALUES (?, ?, 0) RETURNING ma_phan", template, title);
    }

    private void question(String qid, long section, String type, String parent) {
        jdbc.update("INSERT INTO cauhoimauphieu (ma_cau_hoi, ma_phan, noi_dung, loai_cau_hoi, thu_tu, ma_cau_hoi_cha) "
                + "VALUES (?, ?, 'Noi dung', ?, 0, ?)", qid, section, type, parent);
    }

    private long option(String qid, String value) {
        return id("INSERT INTO luachoncauhoi (ma_cau_hoi, noi_dung_lua_chon, gia_tri_lua_chon, thu_tu) "
                + "VALUES (?, ?, ?, 0) RETURNING ma_lua_chon", qid, "Lua chon " + value, value);
    }

    private long answer(String qid, Long optionId) {
        return id("INSERT INTO cautraloi (ma_ho_so, ma_cau_hoi, ma_lua_chon, noi_dung_tra_loi, ma_nguoi_tra_loi) "
                + "VALUES (?, ?, ?, 'tra loi', ?) RETURNING ma_cau_tra_loi", recordId, qid, optionId, accountId);
    }

    private long count(String sql, Object... args) {
        return jdbc.queryForObject(sql, Long.class, args);
    }

    /** Runs the statement, expects the database to refuse it with the given SQLState and constraint name. */
    private void refused(String sqlState, String constraint, String sql, Object... args) {
        jdbc.execute("SAVEPOINT s");
        try {
            Exception ex = assertThrows(Exception.class, () -> jdbc.update(sql, args));
            Throwable root = ex;
            while (root.getCause() != null && !(root instanceof PSQLException)) {
                root = root.getCause();
            }
            PSQLException psql = assertInstanceOf(PSQLException.class, root);
            assertEquals(sqlState, psql.getSQLState());
            assertEquals(constraint, psql.getServerErrorMessage().getConstraint());
        } finally {
            jdbc.execute("ROLLBACK TO SAVEPOINT s");
        }
    }

    @Nested
    class TemplateTree {
        @Test
        @DisplayName("[Happy Path] Xóa mẫu phiếu chưa dùng sẽ xóa cả phần, câu hỏi và lựa chọn")
        void deleteUnusedTemplateRemovesTree() {
            jdbc.update("DELETE FROM mauphieukham WHERE ma_mau_phieu = ?", templateId);
            assertEquals(0, count("SELECT count(*) FROM phanmauphieu WHERE ma_mau_phieu = ?", templateId));
            assertEquals(0, count("SELECT count(*) FROM cauhoimauphieu WHERE ma_cau_hoi IN (?, ?, ?)", parentQ, childQ, radioQ));
            assertEquals(0, count("SELECT count(*) FROM luachoncauhoi WHERE ma_cau_hoi = ?", radioQ));
        }

        @Test
        @DisplayName("[Happy Path] Xóa phần chứa cả câu hỏi cha và con thì thành công")
        void deleteSectionWithParentAndChild() {
            jdbc.update("DELETE FROM phanmauphieu WHERE ma_phan = ?", section1);
            assertEquals(0, count("SELECT count(*) FROM cauhoimauphieu WHERE ma_phan = ?", section1));
        }

        @Test
        @DisplayName("[Alternate Path] Xóa câu hỏi cha thì câu hỏi con còn lại và mã cha về NULL")
        void deleteParentNullsChildParent() {
            jdbc.update("DELETE FROM cauhoimauphieu WHERE ma_cau_hoi = ?", parentQ);
            assertNull(jdbc.queryForObject("SELECT ma_cau_hoi_cha FROM cauhoimauphieu WHERE ma_cau_hoi = ?", String.class, childQ));
        }
    }

    @Nested
    class AnswerRules {
        @Test
        @DisplayName("[Unhappy Path] Câu hỏi đã có câu trả lời không xóa được, kể cả qua phần và mẫu phiếu")
        void answeredQuestionCannotBeDeleted() {
            answer(radioQ, optionYes);
            refused(FK, "fk_cautraloi_cauhoimauphieu", "DELETE FROM cauhoimauphieu WHERE ma_cau_hoi = ?", radioQ);
            refused(FK, "fk_cautraloi_cauhoimauphieu", "DELETE FROM phanmauphieu WHERE ma_phan = ?", section2);
            refused(FK, "fk_cautraloi_cauhoimauphieu", "DELETE FROM mauphieukham WHERE ma_mau_phieu = ?", templateId);
            assertEquals(1, count("SELECT count(*) FROM cautraloi WHERE ma_ho_so = ?", recordId));
        }

        @Test
        @DisplayName("[Unhappy Path] Trả lời lần hai cho cùng hồ sơ và câu hỏi bị từ chối")
        void duplicateAnswerRefused() {
            answer(parentQ, null);
            refused(UNIQUE, "uq_cautraloi_hoso_cauhoi",
                    "INSERT INTO cautraloi (ma_ho_so, ma_cau_hoi) VALUES (?, ?)", recordId, parentQ);
        }

        @Test
        @DisplayName("[Unhappy Path] Lựa chọn thuộc câu hỏi khác bị từ chối")
        void optionOfAnotherQuestionRefused() {
            refused(FK, "fk_cautraloi_luachoncauhoi",
                    "INSERT INTO cautraloi (ma_ho_so, ma_cau_hoi, ma_lua_chon) VALUES (?, ?, ?)", recordId, parentQ, optionYes);
        }

        @Test
        @DisplayName("[Unhappy Path] Xóa lựa chọn đã được chọn bị từ chối")
        void chosenOptionCannotBeDeleted() {
            answer(radioQ, optionYes);
            refused(FK, "fk_cautraloi_luachoncauhoi", "DELETE FROM luachoncauhoi WHERE ma_lua_chon = ?", optionYes);
        }

        @Test
        @DisplayName("[Alternate Path] Xóa hồ sơ sẽ xóa các câu trả lời của hồ sơ")
        void recordDeleteCascadesAnswers() {
            answer(parentQ, null);
            jdbc.update("UPDATE tepdinhkem SET ma_ho_so = NULL WHERE ma_tep_dinh_kem = ?", attachmentId);
            jdbc.update("DELETE FROM hosobenhan WHERE ma_ho_so = ?", recordId);
            assertEquals(0, count("SELECT count(*) FROM cautraloi WHERE ma_ho_so = ?", recordId));
        }

        @Test
        @DisplayName("[Unhappy Path] Xóa mẫu phiếu đang được hồ sơ sử dụng bị từ chối")
        void templateUsedByRecordCannotBeDeleted() {
            jdbc.update("UPDATE hosobenhan SET ma_mau_phieu = ? WHERE ma_ho_so = ?", templateId, recordId);
            refused(FK, "fk_hosobenhan_mauphieukham", "DELETE FROM mauphieukham WHERE ma_mau_phieu = ?", templateId);
        }
    }

    @Nested
    class OptionRules {
        @Test
        @DisplayName("[Unhappy Path] Hai lựa chọn cùng giá trị trong một câu hỏi bị từ chối")
        void duplicateValueInQuestionRefused() {
            refused(UNIQUE, "uq_luachoncauhoi_cauhoi_gia_tri",
                    "INSERT INTO luachoncauhoi (ma_cau_hoi, noi_dung_lua_chon, gia_tri_lua_chon, thu_tu) VALUES (?, 'x', 'YES', 0)", radioQ);
        }

        @Test
        @DisplayName("[Alternate Path] Cùng giá trị ở hai câu hỏi khác nhau được chấp nhận")
        void sameValueInOtherQuestionAccepted() {
            long other = option(parentQ, "YES");
            assertTrue(other > 0);
        }
    }

    @Nested
    class AnswerImageRules {
        @Test
        @DisplayName("[Happy Path] Xóa câu trả lời sẽ xóa các ảnh gắn với nó")
        void deleteAnswerRemovesImages() {
            long answerId = answer(parentQ, null);
            jdbc.update("INSERT INTO anhcautraloi (ma_cau_tra_loi, ma_tep_dinh_kem) VALUES (?, ?)", answerId, attachmentId);
            jdbc.update("DELETE FROM cautraloi WHERE ma_cau_tra_loi = ?", answerId);
            assertEquals(0, count("SELECT count(*) FROM anhcautraloi WHERE ma_cau_tra_loi = ?", answerId));
        }

        @Test
        @DisplayName("[Unhappy Path] Gắn cùng một tệp vào cùng câu trả lời hai lần bị từ chối")
        void duplicateLinkRefused() {
            long answerId = answer(parentQ, null);
            jdbc.update("INSERT INTO anhcautraloi (ma_cau_tra_loi, ma_tep_dinh_kem) VALUES (?, ?)", answerId, attachmentId);
            refused(UNIQUE, "uq_anhcautraloi_cautraloi_tep",
                    "INSERT INTO anhcautraloi (ma_cau_tra_loi, ma_tep_dinh_kem) VALUES (?, ?)", answerId, attachmentId);
        }

        @Test
        @DisplayName("[Alternate Path] Xóa tệp đính kèm thì liên kết ảnh của câu trả lời bị xóa theo")
        void deleteAttachmentRemovesLink() {
            long answerId = answer(parentQ, null);
            jdbc.update("INSERT INTO anhcautraloi (ma_cau_tra_loi, ma_tep_dinh_kem) VALUES (?, ?)", answerId, attachmentId);
            jdbc.update("DELETE FROM tepdinhkem WHERE ma_tep_dinh_kem = ?", attachmentId);
            assertEquals(0, count("SELECT count(*) FROM anhcautraloi WHERE ma_cau_tra_loi = ?", answerId));
        }
    }

    @Nested
    class CheckRules {
        @Test
        @DisplayName("[Unhappy Path] Loại câu hỏi không hợp lệ bị từ chối")
        void unknownQuestionTypeRefused() {
            refused(CHECK, "ck_cauhoimauphieu_loai",
                    "INSERT INTO cauhoimauphieu (ma_cau_hoi, ma_phan, noi_dung, loai_cau_hoi, thu_tu) VALUES ('Z1', ?, 'x', 'bogus', 0)", section1);
        }

        @Test
        @DisplayName("[Unhappy Path] Người điền không hợp lệ bị từ chối")
        void unknownFilledByRefused() {
            refused(CHECK, "ck_phanmauphieu_nguoi_dien",
                    "INSERT INTO phanmauphieu (ma_mau_phieu, tieu_de, thu_tu, nguoi_dien) VALUES (?, 'x', 0, 'nobody')", templateId);
        }

        @Test
        @DisplayName("[Unhappy Path] Văn bản bắt buộc để trống bị từ chối")
        void blankRequiredTextRefused() {
            refused(CHECK, "ck_mauphieukham_ma", "INSERT INTO mauphieukham (ma_mau_phieu, ten_mau_phieu) VALUES ('  ', 'x')");
            refused(CHECK, "ck_mauphieukham_ten", "INSERT INTO mauphieukham (ma_mau_phieu, ten_mau_phieu) VALUES ('Z2', ' ')");
            refused(CHECK, "ck_phanmauphieu_tieu_de", "INSERT INTO phanmauphieu (ma_mau_phieu, tieu_de, thu_tu) VALUES (?, ' ', 0)", templateId);
            refused(CHECK, "ck_luachoncauhoi_gia_tri",
                    "INSERT INTO luachoncauhoi (ma_cau_hoi, noi_dung_lua_chon, gia_tri_lua_chon, thu_tu) VALUES (?, 'x', ' ', 0)", radioQ);
        }

        @Test
        @DisplayName("[Unhappy Path] Câu hỏi là cha của chính nó bị từ chối")
        void questionCannotBeOwnParent() {
            refused(CHECK, "ck_cauhoimauphieu_cha_khac_chinh",
                    "UPDATE cauhoimauphieu SET ma_cau_hoi_cha = ma_cau_hoi WHERE ma_cau_hoi = ?", parentQ);
        }
    }

    @Nested
    class EntityMapping {
        private void flushAndClear() {
            em.flush();
            em.clear();
        }

        @Test
        @DisplayName("[Happy Path] Lưu và đọc lại đủ sáu entity cùng giá trị JSONB")
        void roundTripAllEntities() throws Exception {
            String suffix = UUID.randomUUID().toString().substring(0, 8);
            JsonNode condition = json.readTree("{\"equals\":1}");
            JsonNode array = json.readTree("[\"A\",\"B\"]");
            JsonNode number = json.readTree("42");

            templates.save(FormTemplate.builder().templateId("RT_" + suffix).name("Mau RT").description("mo ta").build());
            FormSection sec = sections.save(FormSection.builder().templateId("RT_" + suffix).title("Phan RT")
                    .displayOrder(1).required(true).filledBy("doctor").build());
            String qid = "RTQ_" + suffix;
            questions.save(FormQuestion.builder().questionId(qid).sectionId(sec.getSectionId()).content("Cau hoi")
                    .questionType("checkbox").displayOrder(2).displayCondition(condition).conditionRule(condition).build());
            QuestionOption opt = options.save(QuestionOption.builder().questionId(qid).label("A").value("A")
                    .displayOrder(0).requiresPhoto(true).photoLabel("Anh").build());
            FormAnswer ans = answers.save(FormAnswer.builder().medicalRecordId(recordId).questionId(qid)
                    .answerValue(array).answeredByAccountId(accountId).build());
            AnswerImage img = answerImages.save(AnswerImage.builder().answerId(ans.getAnswerId())
                    .attachmentId(attachmentId).optionValue("A").build());
            flushAndClear();

            FormTemplate t = templates.findById("RT_" + suffix).orElseThrow();
            assertEquals("Mau RT", t.getName());
            assertEquals("1.0", t.getVersion());
            assertTrue(t.getActive());
            assertNotNull(t.getCreatedAt());
            assertNotNull(t.getUpdatedAt());
            assertFalse(t.isNew());

            FormSection s = sections.findById(sec.getSectionId()).orElseThrow();
            assertEquals("doctor", s.getFilledBy());
            assertTrue(s.getRequired());

            FormQuestion q = questions.findById(qid).orElseThrow();
            assertEquals(condition, q.getDisplayCondition());
            assertEquals(condition, q.getConditionRule());
            assertNull(q.getParentQuestionId());

            QuestionOption o = options.findById(opt.getOptionId()).orElseThrow();
            assertTrue(o.getRequiresPhoto());
            assertEquals("Anh", o.getPhotoLabel());

            FormAnswer a = answers.findById(ans.getAnswerId()).orElseThrow();
            assertEquals(array, a.getAnswerValue());
            assertEquals(accountId, a.getAnsweredByAccountId());

            AnswerImage i = answerImages.findById(img.getAnswerImageId()).orElseThrow();
            assertEquals("A", i.getOptionValue());

            a.setAnswerValue(number);
            answers.saveAndFlush(a);
            em.clear();
            assertEquals(number, answers.findById(ans.getAnswerId()).orElseThrow().getAnswerValue());
        }

        @Test
        @DisplayName("[Happy Path] Hồ sơ đọc được cột mẫu phiếu")
        void newColumnsOnExistingEntities() {
            jdbc.update("UPDATE hosobenhan SET ma_mau_phieu = ? WHERE ma_ho_so = ?", templateId, recordId);
            flushAndClear();
            assertEquals(templateId, records.findById(recordId).orElseThrow().getTemplateId());
        }

        @Test
        @DisplayName("[Unhappy Path] Lưu mẫu phiếu mới trùng mã có sẵn thì lỗi khóa, không ghi đè")
        void duplicateTemplateIdFails() {
            flushAndClear();
            templates.save(FormTemplate.builder().templateId(templateId).name("Trung ma").build());
            assertThrows(Exception.class, () -> em.flush());
        }
    }

    @Nested
    class DuplicateQuestionId {
        @Test
        @DisplayName("[Unhappy Path] Lưu câu hỏi mới trùng mã có sẵn thì lỗi khóa, không ghi đè")
        void duplicateQuestionIdFails() {
            em.flush();
            em.clear();
            questions.save(FormQuestion.builder().questionId(parentQ).sectionId(section1).content("Trung ma")
                    .questionType("text").displayOrder(0).build());
            assertThrows(Exception.class, () -> em.flush());
        }
    }
}

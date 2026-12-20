package com.example.drmayday.features.form.service.impl;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.entity.FormAnswer;
import com.example.drmayday.entity.FormQuestion;
import com.example.drmayday.entity.FormSection;
import com.example.drmayday.entity.MedicalRecord;
import com.example.drmayday.entity.QuestionOption;
import com.example.drmayday.features.form.dto.AnswerItemRequest;
import com.example.drmayday.features.form.service.impl.FormAnswerWriter.Action;
import com.example.drmayday.features.form.service.impl.FormAnswerWriter.ResolvedAnswer;
import com.example.drmayday.repository.FormAnswerRepository;
import com.example.drmayday.repository.FormQuestionRepository;
import com.example.drmayday.repository.FormSectionRepository;
import com.example.drmayday.repository.QuestionOptionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.dao.DataIntegrityViolationException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.JsonNodeFactory;

import java.sql.SQLException;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class FormAnswerWriterTest {

    private static final String TEMPLATE = "T1";
    private static final ObjectMapper JSON = new ObjectMapper();

    @Mock FormQuestionRepository questionRepository;
    @Mock FormSectionRepository sectionRepository;
    @Mock QuestionOptionRepository optionRepository;
    @Mock FormAnswerRepository answerRepository;

    FormLockSupport locks;
    FormAnswerWriter writer;

    @BeforeEach
    void setUp() {
        locks = org.mockito.Mockito.spy(new FormLockSupport());
        org.mockito.Mockito.doNothing().when(locks).startLockTimeout();
        org.mockito.Mockito.doReturn("0").when(locks).currentLockTimeout();
        org.mockito.Mockito.doNothing().when(locks).restoreLockTimeout(any());
        writer = new FormAnswerWriter(questionRepository, sectionRepository, optionRepository, answerRepository, locks);
        when(sectionRepository.findAllById(any())).thenReturn(List.of(
                section(1L, "both"), section(2L, "doctor")));
        when(optionRepository.findByQuestionIdIn(any())).thenReturn(List.of(
                option(10L, "r", "YES", true), option(11L, "r", "NO", false),
                option(20L, "c", "A", false), option(21L, "c", "B", true)));
    }

    private static FormSection section(long id, String filledBy) {
        return FormSection.builder().sectionId(id).templateId(TEMPLATE).filledBy(filledBy).build();
    }

    private static QuestionOption option(long id, String question, String value, boolean extra) {
        return QuestionOption.builder().optionId(id).questionId(question).value(value).allowExtraText(extra).build();
    }

    private void questions(String... idAndType) {
        List<FormQuestion> list = new java.util.ArrayList<>();
        for (String s : idAndType) {
            String[] p = s.split(":");
            long sectionId = p.length > 2 ? Long.parseLong(p[2]) : 1L;
            list.add(FormQuestion.builder().questionId(p[0]).questionType(p[1]).sectionId(sectionId).build());
        }
        when(questionRepository.lockAllForShare(any())).thenReturn(list);
    }

    private static AnswerItemRequest item(String q, Object option, Object text, String valueJson) {
        JsonNode value = valueJson == null ? null : JSON.readTree(valueJson);
        return new AnswerItemRequest(q,
                option == null ? null : JSON.valueToTree(option),
                text == null ? null : JSON.valueToTree(text), value);
    }

    private List<ResolvedAnswer> validate(AnswerItemRequest... items) {
        return writer.validate(TEMPLATE, List.of(items), false);
    }

    private static void assertInvalid(Runnable action, String questionId) {
        AppException ex = assertThrows(AppException.class, action::run);
        assertEquals(ErrorCode.ANSWER_INVALID, ex.getErrorCode());
        assertTrue(ex.getCustomMessage().contains(questionId), ex.getCustomMessage());
    }

    @Nested
    @DisplayName("validate")
    class Validate {

        @Test
        @DisplayName("[Happy Path] Không có item nào thì trả danh sách rỗng và không đọc mẫu")
        void noItems() {
            assertTrue(writer.validate(TEMPLATE, null, false).isEmpty());
            assertTrue(writer.validate(TEMPLATE, List.of(), false).isEmpty());
            verify(questionRepository, never()).lockAllForShare(any());
        }

        @Test
        @DisplayName("[Happy Path] Text, date, number, radio, checkbox hợp lệ được phân giải đúng giá trị lưu")
        void validShapes() {
            questions("t:text", "d:date", "n:number", "r:radio", "c:checkbox");
            List<ResolvedAnswer> out = validate(
                    item("t", null, "hello", null),
                    item("d", null, "2026-02-28", null),
                    item("n", null, null, "12.50"),
                    item("r", 10, "ghi rõ", null),
                    item("c", null, null, "[\"A\",\"B\"]"));
            assertEquals("hello", out.get(0).text());
            assertEquals("2026-02-28", out.get(1).text());
            assertTrue(out.get(2).value().isNumber());
            assertEquals(10L, out.get(3).optionId());
            assertEquals("YES", out.get(3).value().stringValue());
            assertEquals("ghi rõ", out.get(3).text());
            assertEquals("[\"A\",\"B\"]", out.get(4).value().toString());
            assertNull(out.get(4).optionId());
        }

        @Test
        @DisplayName("[Alternate Path] Item rỗng (null, chuỗi trắng, mảng rỗng) được hiểu là xóa, riêng image_upload và mix_text_image giữ dòng")
        void emptyItems() {
            questions("t:text", "c:checkbox", "i:image_upload", "m:mix_text_image");
            List<ResolvedAnswer> out = validate(
                    item("t", null, "   ", null), item("c", null, null, "[]"),
                    item("i", null, null, null), item("m", null, null, "null"));
            assertEquals(Action.DELETE, out.get(0).action());
            assertEquals(Action.DELETE, out.get(1).action());
            assertEquals(Action.ENSURE_EMPTY, out.get(2).action());
            assertEquals(Action.ENSURE_EMPTY_CLEAR_TEXT, out.get(3).action());
        }

        @Test
        @DisplayName("[Unhappy Path] question_id lặp lại trong một request bị INVALID_PARAMETER_VALUE")
        void duplicates() {
            questions("t:text");
            AppException ex = assertThrows(AppException.class,
                    () -> validate(item("t", null, "a", null), item("t", null, "b", null)));
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE, ex.getErrorCode());
        }

        @Test
        @DisplayName("[Unhappy Path] Câu hỏi không có hoặc thuộc mẫu khác bị ANSWER_INVALID")
        void unknownQuestion() {
            questions("t:text");
            assertInvalid(() -> validate(item("ghost", null, "a", null)), "ghost");
            when(sectionRepository.findAllById(any())).thenReturn(List.of(
                    FormSection.builder().sectionId(1L).templateId("OTHER").filledBy("both").build()));
            assertInvalid(() -> validate(item("t", null, "a", null)), "t");
        }

        @Test
        @DisplayName("[Unhappy Path] Bệnh nhân điền phần của bác sĩ bị FORM_SECTION_NOT_FOR_PATIENT, bác sĩ thì được")
        void sectionForPatient() {
            questions("x:text:2");
            AppException ex = assertThrows(AppException.class,
                    () -> writer.validate(TEMPLATE, List.of(item("x", null, "a", null)), true));
            assertEquals(ErrorCode.FORM_SECTION_NOT_FOR_PATIENT, ex.getErrorCode());
            assertEquals(1, writer.validate(TEMPLATE, List.of(item("x", null, "a", null)), false).size());
        }

        @Test
        @DisplayName("[Unhappy Path] Mỗi dạng sai của từng loại câu hỏi đều bị ANSWER_INVALID kèm mã câu hỏi")
        void wrongShapes() {
            questions("t:text", "d:date", "n:number", "r:radio", "c:checkbox", "i:image_upload", "l:label");
            assertInvalid(() -> validate(item("l", null, "a", null)), "l");
            assertInvalid(() -> validate(item("t", null, "a", "1")), "t");
            assertInvalid(() -> validate(item("t", null, 5, null)), "t");
            assertInvalid(() -> validate(item("t", null, true, null)), "t");
            assertInvalid(() -> validate(item("d", null, "2026-02-30", null)), "d");
            assertInvalid(() -> validate(item("d", null, "1/2/2026", null)), "d");
            assertInvalid(() -> validate(item("n", null, null, "\"5\"")), "n");
            assertInvalid(() -> validate(item("n", null, null, "true")), "n");
            assertInvalid(() -> validate(item("n", null, "5", null)), "n");
            assertInvalid(() -> validate(item("r", 999, null, null)), "r");
            assertInvalid(() -> validate(item("r", "10", null, null)), "r");
            assertInvalid(() -> validate(item("r", null, "chỉ chữ", null)), "r");
            assertInvalid(() -> validate(item("r", 11, "không cho nhập", null)), "r");
            assertInvalid(() -> validate(item("c", null, null, "[\"A\",\"A\"]")), "c");
            assertInvalid(() -> validate(item("c", null, null, "[\"Z\"]")), "c");
            assertInvalid(() -> validate(item("c", null, null, "[1]")), "c");
            assertInvalid(() -> validate(item("c", null, null, "\"A\"")), "c");
            assertInvalid(() -> validate(item("c", null, "chữ", "[\"A\"]")), "c");
            assertInvalid(() -> validate(item("i", null, "x", null)), "i");
        }

        @Test
        @DisplayName("[Unhappy Path] answer_text dài quá giới hạn bị ANSWER_INVALID")
        void tooLong() {
            questions("t:text");
            assertInvalid(() -> validate(item("t", null, "x".repeat(FormAnswerWriter.MAX_TEXT_LENGTH + 1), null)), "t");
            assertEquals(1, validate(item("t", null, "x".repeat(FormAnswerWriter.MAX_TEXT_LENGTH), null)).size());
        }

        @Test
        @DisplayName("[Alternate Path] Câu trả lời cho câu hỏi bị điều kiện ẩn vẫn được nhận")
        void hiddenQuestionAccepted() {
            questions("t:text");
            assertEquals(1, validate(item("t", null, "a", null)).size());
        }
    }

    @Nested
    @DisplayName("write")
    class Write {

        private final MedicalRecord record = MedicalRecord.builder().medicalRecordId(5L).build();

        @Test
        @DisplayName("[Happy Path] Thêm dòng mới, ghi đè dòng cũ trên entity đang quản lý và xóa dòng khi item trống")
        void insertOverwriteDelete() {
            FormAnswer old = FormAnswer.builder().answerId(1L).questionId("t").optionId(10L).answerText("cũ")
                    .answeredByAccountId(1L).build();
            FormAnswer gone = FormAnswer.builder().answerId(2L).questionId("g").build();
            when(answerRepository.findByMedicalRecordIdAndQuestionIdIn(any(), any())).thenReturn(List.of(old, gone));

            writer.write(record, List.of(
                    new ResolvedAnswer("t", Action.UPSERT, null, "mới", null),
                    new ResolvedAnswer("n", Action.UPSERT, null, null, JsonNodeFactory.instance.numberNode(3)),
                    new ResolvedAnswer("g", Action.DELETE, null, null, null)), 9L);

            assertNull(old.getOptionId());
            assertEquals("mới", old.getAnswerText());
            assertEquals(9L, old.getAnsweredByAccountId());
            ArgumentCaptor<FormAnswer> saved = ArgumentCaptor.forClass(FormAnswer.class);
            verify(answerRepository).save(saved.capture());
            assertEquals("n", saved.getValue().getQuestionId());
            assertEquals(5L, saved.getValue().getMedicalRecordId());
            assertEquals(9L, saved.getValue().getAnsweredByAccountId());
            verify(answerRepository).delete(gone);
            verify(answerRepository).flush();
        }

        @Test
        @DisplayName("[Alternate Path] image_upload giữ nguyên dòng cũ, mix_text_image xóa chữ và đổi người trả lời")
        void imageRows() {
            FormAnswer img = FormAnswer.builder().questionId("i").answeredByAccountId(1L).build();
            FormAnswer mix = FormAnswer.builder().questionId("m").answerText("chữ").answeredByAccountId(1L).build();
            when(answerRepository.findByMedicalRecordIdAndQuestionIdIn(any(), any())).thenReturn(List.of(img, mix));

            writer.write(record, List.of(
                    new ResolvedAnswer("i", Action.ENSURE_EMPTY, null, null, null),
                    new ResolvedAnswer("m", Action.ENSURE_EMPTY_CLEAR_TEXT, null, null, null)), 9L);

            assertEquals(1L, img.getAnsweredByAccountId());
            assertNull(mix.getAnswerText());
            assertEquals(9L, mix.getAnsweredByAccountId());
            verify(answerRepository, never()).save(any());
        }

        @Test
        @DisplayName("[Exception Path] Lựa chọn bị xóa giữa lúc kiểm tra và ghi (23503) trở thành ANSWER_INVALID")
        void foreignKeyRace() {
            when(answerRepository.findByMedicalRecordIdAndQuestionIdIn(any(), any())).thenReturn(List.of());
            SQLException sql = new SQLException("violates foreign key constraint \"fk_cautraloi_luachoncauhoi\"", "23503");
            doThrow(new DataIntegrityViolationException("x", sql)).when(answerRepository).flush();

            AppException ex = assertThrows(AppException.class, () -> writer.write(record,
                    List.of(new ResolvedAnswer("r", Action.UPSERT, 10L, null, null)), 9L));
            assertEquals(ErrorCode.ANSWER_INVALID, ex.getErrorCode());
        }

        @Test
        @DisplayName("[Exception Path] Lỗi toàn vẹn khác không bị nuốt")
        void otherIntegrityErrorPropagates() {
            when(answerRepository.findByMedicalRecordIdAndQuestionIdIn(any(), any())).thenReturn(List.of());
            doThrow(new DataIntegrityViolationException("other")).when(answerRepository).flush();
            assertThrows(DataIntegrityViolationException.class, () -> writer.write(record,
                    List.of(new ResolvedAnswer("t", Action.UPSERT, null, "a", null)), 9L));
        }

        @Test
        @DisplayName("[Alternate Path] Danh sách rỗng không đọc cũng không ghi")
        void emptyList() {
            writer.write(record, List.of(), 9L);
            verify(answerRepository, never()).flush();
        }
    }
}

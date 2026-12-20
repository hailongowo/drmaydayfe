package com.example.drmayday.features.form.service.impl;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.entity.FormQuestion;
import com.example.drmayday.entity.FormSection;
import com.example.drmayday.entity.FormTemplate;
import com.example.drmayday.entity.QuestionOption;
import com.example.drmayday.features.form.dto.CreateOptionRequest;
import com.example.drmayday.features.form.dto.CreateQuestionRequest;
import com.example.drmayday.features.form.dto.CreateSectionRequest;
import com.example.drmayday.features.form.dto.CreateTemplateRequest;
import com.example.drmayday.features.form.dto.QuestionResponse;
import com.example.drmayday.features.form.dto.TemplateTreeResponse;
import com.example.drmayday.features.form.dto.UpdateOptionRequest;
import com.example.drmayday.features.form.dto.UpdateQuestionRequest;
import com.example.drmayday.features.form.dto.UpdateSectionRequest;
import com.example.drmayday.features.form.dto.UpdateTemplateRequest;
import com.example.drmayday.repository.FormAnswerRepository;
import com.example.drmayday.repository.FormQuestionRepository;
import com.example.drmayday.repository.FormSectionRepository;
import com.example.drmayday.repository.FormTemplateRepository;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.QuestionOptionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import tools.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FormTemplateServiceImplTest {

    @Mock FormTemplateRepository templates;
    @Mock FormSectionRepository sections;
    @Mock FormQuestionRepository questions;
    @Mock QuestionOptionRepository options;
    @Mock MedicalRecordRepository records;
    @Mock FormAnswerRepository answers;
    @Spy FormLockSupport locks = new FormLockSupport();
    @InjectMocks FormTemplateServiceImpl service;

    @BeforeEach
    void noRealLocks() {
        // No database here: the lock timeout and the template lock are plain native queries.
        lenient().doNothing().when(locks).startLockTimeout();
        lenient().doNothing().when(locks).lockTemplate(any());
    }

    private final ObjectMapper json = new ObjectMapper();

    private static CreateTemplateRequest template(String id) {
        return new CreateTemplateRequest(id, "  Phiếu  ", null, null, null);
    }

    private static CreateOptionRequest option(String value, int order) {
        return new CreateOptionRequest("Lựa chọn " + value, value, order, null, null, null);
    }

    private static CreateQuestionRequest question(String id, String type, List<CreateOptionRequest> opts) {
        return new CreateQuestionRequest(id, "Nội dung", type, 1, null, null, null, null, null, null, null, opts);
    }

    private static FormSection section(long id, String templateId) {
        return FormSection.builder().sectionId(id).templateId(templateId).title("P").displayOrder(1).build();
    }

    private static AppException thrown(Runnable action) {
        return assertThrows(AppException.class, action::run);
    }

    @Nested
    @DisplayName("createTemplate")
    class CreateTemplateTests {
        @Test
        @DisplayName("[Happy Path] Cắt mã và tên, áp mặc định phiên bản 1.0 và đang hoạt động")
        void defaults() {
            when(templates.existsById("TMPL_1")).thenReturn(false);
            when(templates.saveAndFlush(any(FormTemplate.class))).thenAnswer(i -> i.getArgument(0));

            var response = service.createTemplate(template("  TMPL_1  "));

            assertEquals("TMPL_1", response.codeTemplate());
            assertEquals("Phiếu", response.name());
            assertEquals("1.0", response.version());
            assertTrue(response.active());
        }

        @Test
        @DisplayName("[Unhappy Path] Mã đã tồn tại trả TEMPLATE_CODE_ALREADY_EXISTS và không ghi")
        void existing() {
            when(templates.existsById("TMPL_1")).thenReturn(true);

            assertEquals(ErrorCode.TEMPLATE_CODE_ALREADY_EXISTS,
                    thrown(() -> service.createTemplate(template("TMPL_1"))).getErrorCode());
            verify(templates, never()).saveAndFlush(any());
        }

        @Test
        @DisplayName("[Unhappy Path] Mã sai định dạng, quá dài, rỗng hoặc 'all' trả INVALID_PARAMETER_VALUE kèm thông báo riêng")
        void badIds() {
            for (String id : new String[]{"TMPL/1", "has space", "all", "a".repeat(101), "  "}) {
                AppException ex = thrown(() -> service.createTemplate(template(id)));
                assertEquals(ErrorCode.INVALID_PARAMETER_VALUE, ex.getErrorCode());
                assertTrue(ex.getCustomMessage() != null && !ex.getCustomMessage().isBlank());
            }
        }

        @Test
        @DisplayName("[Unhappy Path] Phiên bản chỉ có khoảng trắng bị từ chối")
        void blankVersion() {
            var request = new CreateTemplateRequest("TMPL_1", "Phiếu", null, "   ", null);
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE, thrown(() -> service.createTemplate(request)).getErrorCode());
        }

        @Test
        @DisplayName("[Exception Path] Hai yêu cầu đua nhau, vi phạm pk_mauphieukham được dịch thành 409")
        void raceOnPrimaryKey() {
            when(templates.existsById("TMPL_1")).thenReturn(false);
            when(templates.saveAndFlush(any(FormTemplate.class))).thenThrow(new DataIntegrityViolationException(
                    "insert failed",
                    new RuntimeException("duplicate key value violates unique constraint \"pk_mauphieukham\"")));

            assertEquals(ErrorCode.TEMPLATE_CODE_ALREADY_EXISTS,
                    thrown(() -> service.createTemplate(template("TMPL_1"))).getErrorCode());
        }

        @Test
        @DisplayName("[Exception Path] Lỗi toàn vẹn khác không bị nuốt")
        void otherIntegrityErrorPropagates() {
            when(templates.existsById("TMPL_1")).thenReturn(false);
            when(templates.saveAndFlush(any(FormTemplate.class))).thenThrow(new DataIntegrityViolationException("other"));

            assertThrows(DataIntegrityViolationException.class, () -> service.createTemplate(template("TMPL_1")));
        }
    }

    @Nested
    @DisplayName("createSection")
    class CreateSectionTests {
        @Test
        @DisplayName("[Happy Path] Thêm phần với mặc định both và không bắt buộc")
        void defaults() {
            when(templates.existsById("T")).thenReturn(true);
            when(sections.saveAndFlush(any(FormSection.class))).thenAnswer(i -> {
                FormSection s = i.getArgument(0);
                s.setSectionId(5L);
                return s;
            });

            var response = service.createSection("T", new CreateSectionRequest(" Tiền sử ", 1, null, null));

            assertEquals(5L, response.sectionId());
            assertEquals("Tiền sử", response.title());
            assertEquals("both", response.filledBy());
            assertEquals(false, response.required());
        }

        @Test
        @DisplayName("[Unhappy Path] Mẫu không tồn tại trả TEMPLATE_NOT_FOUND")
        void unknownTemplate() {
            when(templates.existsById("T")).thenReturn(false);
            assertEquals(ErrorCode.TEMPLATE_NOT_FOUND,
                    thrown(() -> service.createSection("T", new CreateSectionRequest("P", 1, null, null))).getErrorCode());
        }

        @Test
        @DisplayName("[Unhappy Path] filled_by ngoài ba giá trị cho phép bị từ chối, không chuẩn hoá patdoc")
        void badFilledBy() {
            when(templates.existsById("T")).thenReturn(true);
            AppException ex = thrown(() -> service.createSection("T", new CreateSectionRequest("P", 1, null, "patdoc")));
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE, ex.getErrorCode());
            verify(sections, never()).saveAndFlush(any());
        }
    }

    @Nested
    @DisplayName("createQuestion")
    class CreateQuestionTests {
        private void givenSection() {
            when(sections.lockForShare(1L)).thenReturn(Optional.of(section(1L, "T")));
            lenient().when(sections.findTemplateIdBySectionId(1L)).thenReturn(Optional.of("T"));
        }

        @Test
        @DisplayName("[Happy Path] Câu radio được ghi cùng lựa chọn, lựa chọn trả về đã sắp xếp theo order")
        void radioWithOptions() {
            givenSection();
            when(questions.existsById("Q1")).thenReturn(false);
            when(questions.saveAndFlush(any(FormQuestion.class))).thenAnswer(i -> i.getArgument(0));
            when(options.saveAllAndFlush(any())).thenAnswer(i -> {
                long id = 1;
                List<QuestionOption> list = i.getArgument(0);
                for (QuestionOption o : list) {
                    o.setOptionId(id++);
                }
                return list;
            });

            QuestionResponse response = service.createQuestion(1L, question("Q1", "radio",
                    List.of(option("YES", 2), option("NO", 1))));

            assertEquals(2, response.options().size());
            assertEquals("NO", response.options().get(0).optionValue());
            assertEquals("YES", response.options().get(1).optionValue());
            assertEquals(1L, response.sectionId());
        }

        @Test
        @DisplayName("[Alternate Path] Câu text không gọi ghi lựa chọn và trả danh sách rỗng")
        void textWithoutOptions() {
            givenSection();
            when(questions.existsById("Q1")).thenReturn(false);
            when(questions.saveAndFlush(any(FormQuestion.class))).thenAnswer(i -> i.getArgument(0));

            QuestionResponse response = service.createQuestion(1L, question("Q1", "text", null));

            assertTrue(response.options().isEmpty());
            verify(options, never()).saveAllAndFlush(any());
        }

        @Test
        @DisplayName("[Alternate Path] JSON null lưu NULL, JSON object được lưu nguyên")
        void jsonValues() {
            givenSection();
            when(questions.existsById("Q1")).thenReturn(false);
            when(questions.saveAndFlush(any(FormQuestion.class))).thenAnswer(i -> i.getArgument(0));
            var request = new CreateQuestionRequest("Q1", "Nội dung", "text", 1, null, null, null,
                    json.readTree("{\"question_id\":\"A\"}"), json.readTree("null"), null, null, null);

            service.createQuestion(1L, request);

            ArgumentCaptor<FormQuestion> captor = ArgumentCaptor.forClass(FormQuestion.class);
            verify(questions).saveAndFlush(captor.capture());
            assertEquals("A", captor.getValue().getDisplayCondition().path("question_id").asString());
            assertNull(captor.getValue().getConditionRule());
        }

        @Test
        @DisplayName("[Unhappy Path] Phần không tồn tại trả TEMPLATE_SECTION_NOT_FOUND trước mọi kiểm tra khác")
        void unknownSection() {
            when(sections.lockForShare(1L)).thenReturn(Optional.empty());
            assertEquals(ErrorCode.TEMPLATE_SECTION_NOT_FOUND,
                    thrown(() -> service.createQuestion(1L, question("Q1", "bogus", null))).getErrorCode());
        }

        @Test
        @DisplayName("[Unhappy Path] Số lựa chọn và loại câu hỏi không khớp bị từ chối, không ghi gì")
        void optionRules() {
            givenSection();
            var ex1 = thrown(() -> service.createQuestion(1L, question("Q1", "radio", List.of(option("A", 1)))));
            var ex2 = thrown(() -> service.createQuestion(1L, question("Q1", "checkbox", List.of())));
            var ex3 = thrown(() -> service.createQuestion(1L, question("Q1", "text", List.of(option("A", 1)))));
            for (AppException ex : List.of(ex1, ex2, ex3)) {
                assertEquals(ErrorCode.INVALID_PARAMETER_VALUE, ex.getErrorCode());
            }
            verify(questions, never()).saveAndFlush(any());
        }

        @Test
        @DisplayName("[Unhappy Path] Giá trị lựa chọn trùng sau khi cắt khoảng trắng bị từ chối, thông báo nêu giá trị")
        void duplicateOptionValue() {
            givenSection();
            AppException ex = thrown(() -> service.createQuestion(1L,
                    question("Q1", "radio", List.of(option("YES", 1), option(" YES ", 2)))));
            assertTrue(ex.getCustomMessage().contains("YES"));
        }

        @Test
        @DisplayName("[Unhappy Path] Loại câu hỏi sai hoa thường và label bắt buộc bị từ chối")
        void typeRules() {
            givenSection();
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE,
                    thrown(() -> service.createQuestion(1L, question("Q1", "Radio", null))).getErrorCode());
            var required = new CreateQuestionRequest("Q1", "N", "label", 1, null, true, null, null, null, null, null, null);
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE,
                    thrown(() -> service.createQuestion(1L, required)).getErrorCode());
        }

        @Test
        @DisplayName("[Unhappy Path] JSON điều kiện là mảng bị từ chối")
        void jsonArray() {
            givenSection();
            var request = new CreateQuestionRequest("Q1", "N", "text", 1, null, null, null,
                    json.readTree("[1]"), null, null, null, null);
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE,
                    thrown(() -> service.createQuestion(1L, request)).getErrorCode());
        }

        @Test
        @DisplayName("[Unhappy Path] Câu cha không tồn tại trả 404, câu cha ở mẫu khác trả 400")
        void parentRules() {
            givenSection();
            when(questions.lockForShare("MISSING")).thenReturn(Optional.empty());
            when(questions.lockForShare("OTHER")).thenReturn(
                    Optional.of(FormQuestion.builder().questionId("OTHER").sectionId(9L).build()));
            when(sections.findById(9L)).thenReturn(Optional.of(section(9L, "OTHER_TMPL")));

            var missing = new CreateQuestionRequest("Q1", "N", "text", 1, null, null, "MISSING", null, null, null, null, null);
            var other = new CreateQuestionRequest("Q1", "N", "text", 1, null, null, "OTHER", null, null, null, null, null);

            assertEquals(ErrorCode.TEMPLATE_QUESTION_NOT_FOUND,
                    thrown(() -> service.createQuestion(1L, missing)).getErrorCode());
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE,
                    thrown(() -> service.createQuestion(1L, other)).getErrorCode());
        }

        @Test
        @DisplayName("[Unhappy Path] question_id đã tồn tại trả QUESTION_ID_ALREADY_EXISTS")
        void existingId() {
            givenSection();
            when(questions.existsById("Q1")).thenReturn(true);
            assertEquals(ErrorCode.QUESTION_ID_ALREADY_EXISTS,
                    thrown(() -> service.createQuestion(1L, question("Q1", "text", null))).getErrorCode());
        }

        @Test
        @DisplayName("[Exception Path] Đua khoá, vi phạm pk_cauhoimauphieu thành 409 và không ghi lựa chọn")
        void raceOnPrimaryKey() {
            givenSection();
            when(questions.existsById("Q1")).thenReturn(false);
            when(questions.saveAndFlush(any(FormQuestion.class))).thenThrow(new DataIntegrityViolationException(
                    "x", new RuntimeException("violates unique constraint \"pk_cauhoimauphieu\"")));

            var request = question("Q1", "radio", List.of(option("A", 1), option("B", 2)));
            assertEquals(ErrorCode.QUESTION_ID_ALREADY_EXISTS,
                    thrown(() -> service.createQuestion(1L, request)).getErrorCode());
            verify(options, never()).saveAllAndFlush(any());
        }
    }

    @Nested
    @DisplayName("getTemplateTree")
    class GetTemplateTreeTests {
        @Test
        @DisplayName("[Unhappy Path] Mẫu không tồn tại trả TEMPLATE_NOT_FOUND")
        void unknown() {
            when(templates.findById("T")).thenReturn(Optional.empty());
            assertEquals(ErrorCode.TEMPLATE_NOT_FOUND, thrown(() -> service.getTemplateTree("T")).getErrorCode());
        }

        @Test
        @DisplayName("[Alternate Path] Mẫu không có phần trả sections rỗng và không truy vấn câu hỏi hay lựa chọn")
        void empty() {
            when(templates.findById("T")).thenReturn(Optional.of(FormTemplate.builder().templateId("T").name("X").build()));
            when(sections.findByTemplateId("T")).thenReturn(List.of());

            TemplateTreeResponse tree = service.getTemplateTree("T");

            assertTrue(tree.sections().isEmpty());
            verify(questions, never()).findBySectionIdIn(any());
            verify(options, never()).findByQuestionIdIn(any());
        }

        @Test
        @DisplayName("[Happy Path] Sắp xếp mọi tầng theo order (null cuối) rồi theo id, gom đúng con vào cha")
        void sortsEveryLevel() {
            when(templates.findById("T")).thenReturn(Optional.of(FormTemplate.builder().templateId("T").name("X").build()));
            when(sections.findByTemplateId("T")).thenReturn(List.of(
                    FormSection.builder().sectionId(2L).templateId("T").title("B").displayOrder(null).build(),
                    FormSection.builder().sectionId(3L).templateId("T").title("C").displayOrder(1).build(),
                    FormSection.builder().sectionId(1L).templateId("T").title("A").displayOrder(1).build()));
            when(questions.findBySectionIdIn(any())).thenReturn(List.of(
                    FormQuestion.builder().questionId("Q_B").sectionId(1L).displayOrder(2).build(),
                    FormQuestion.builder().questionId("Q_A").sectionId(1L).displayOrder(2).build(),
                    FormQuestion.builder().questionId("Q_C").sectionId(1L).displayOrder(1).build()));
            when(options.findByQuestionIdIn(any())).thenReturn(List.of(
                    QuestionOption.builder().optionId(2L).questionId("Q_C").label("b").value("b").displayOrder(1).build(),
                    QuestionOption.builder().optionId(1L).questionId("Q_C").label("a").value("a").displayOrder(1).build()));

            TemplateTreeResponse tree = service.getTemplateTree("T");

            assertEquals(List.of(1L, 3L, 2L), tree.sections().stream().map(s -> s.sectionId()).toList());
            var questionsOfFirst = tree.sections().get(0).questions();
            assertEquals(List.of("Q_C", "Q_A", "Q_B"), questionsOfFirst.stream().map(q -> q.questionId()).toList());
            assertEquals(List.of(1L, 2L), questionsOfFirst.get(0).options().stream().map(o -> o.id()).toList());
            assertTrue(tree.sections().get(1).questions().isEmpty());
        }
    }

    @Nested
    @DisplayName("listTemplates")
    class ListTemplatesTests {
        @Test
        @DisplayName("[Happy Path] Đổi page từ 1 sang chỉ số 0 của Spring và trả page bắt đầu từ 1")
        void mapsPage() {
            var row = FormTemplate.builder().templateId("T").name("Phiếu").build();
            when(templates.findFiltered(eq(true), any())).thenReturn(new PageImpl<>(List.of(row), PageRequest.of(1, 5), 6));

            var result = service.listTemplates(true, 2, 5);

            assertEquals(2, result.page());
            assertEquals(5, result.size());
            assertEquals(6, result.totalElements());
            assertEquals(2, result.totalPages());
            assertEquals("T", result.content().get(0).codeTemplate());
        }

        @Test
        @DisplayName("[Unhappy Path] page nhỏ hơn 1 hoặc limit ngoài 1 đến 100 trả INVALID_PARAMETER_VALUE")
        void rejectsBadPaging() {
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE, thrown(() -> service.listTemplates(null, 0, 10)).getErrorCode());
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE, thrown(() -> service.listTemplates(null, 1, 0)).getErrorCode());
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE, thrown(() -> service.listTemplates(null, 1, 101)).getErrorCode());
            verify(templates, never()).findFiltered(any(), any());
        }
    }

    @Nested
    @DisplayName("updateTemplate")
    class UpdateTemplateTests {
        private FormTemplate stored() {
            return FormTemplate.builder().templateId("T").name("Cũ").description("Mô tả").version("1.0").active(true).build();
        }

        @Test
        @DisplayName("[Happy Path] Cắt khoảng trắng và ghi các trường được gửi")
        void updatesFields() {
            when(templates.findById("T")).thenReturn(Optional.of(stored()));
            when(templates.saveAndFlush(any(FormTemplate.class))).thenAnswer(i -> i.getArgument(0));

            var response = service.updateTemplate("T", new UpdateTemplateRequest("  Mới ", " ", "2.0", false));

            assertEquals("Mới", response.name());
            assertNull(response.description());
            assertEquals("2.0", response.version());
            assertEquals(false, response.active());
        }

        @Test
        @DisplayName("[Alternate Path] Trường null giữ nguyên giá trị đang lưu")
        void nullKeepsStored() {
            when(templates.findById("T")).thenReturn(Optional.of(stored()));
            when(templates.saveAndFlush(any(FormTemplate.class))).thenAnswer(i -> i.getArgument(0));

            var response = service.updateTemplate("T", new UpdateTemplateRequest(null, null, null, null));

            assertEquals("Cũ", response.name());
            assertEquals("Mô tả", response.description());
            assertEquals("1.0", response.version());
            assertTrue(response.active());
        }

        @Test
        @DisplayName("[Unhappy Path] Mẫu không tồn tại trả TEMPLATE_NOT_FOUND")
        void notFound() {
            when(templates.findById("T")).thenReturn(Optional.empty());

            assertEquals(ErrorCode.TEMPLATE_NOT_FOUND,
                    thrown(() -> service.updateTemplate("T", new UpdateTemplateRequest("A", null, null, null))).getErrorCode());
        }

        @Test
        @DisplayName("[Unhappy Path] Tên hoặc phiên bản rỗng sau khi cắt trả INVALID_PARAMETER_VALUE và không ghi")
        void blankRejected() {
            when(templates.findById("T")).thenReturn(Optional.of(stored()));

            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE,
                    thrown(() -> service.updateTemplate("T", new UpdateTemplateRequest(" ", null, null, null))).getErrorCode());
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE,
                    thrown(() -> service.updateTemplate("T", new UpdateTemplateRequest(null, null, " ", null))).getErrorCode());
            verify(templates, never()).saveAndFlush(any());
        }
    }

    @Nested
    @DisplayName("deleteTemplate")
    class DeleteTemplateTests {
        @Test
        @DisplayName("[Happy Path] Mẫu chưa có hồ sơ được xóa")
        void deletes() {
            when(templates.existsById("T")).thenReturn(true);
            when(records.existsByTemplateId("T")).thenReturn(false);

            service.deleteTemplate("T");

            verify(templates).deleteById("T");
        }

        @Test
        @DisplayName("[Unhappy Path] Mẫu không tồn tại trả TEMPLATE_NOT_FOUND")
        void notFound() {
            when(templates.existsById("T")).thenReturn(false);

            assertEquals(ErrorCode.TEMPLATE_NOT_FOUND, thrown(() -> service.deleteTemplate("T")).getErrorCode());
            verify(templates, never()).deleteById(any());
        }

        @Test
        @DisplayName("[Unhappy Path] Mẫu đã có hồ sơ trả TEMPLATE_IN_USE và không xóa")
        void inUse() {
            when(templates.existsById("T")).thenReturn(true);
            when(records.existsByTemplateId("T")).thenReturn(true);

            assertEquals(ErrorCode.TEMPLATE_IN_USE, thrown(() -> service.deleteTemplate("T")).getErrorCode());
            verify(templates, never()).deleteById(any());
        }

        @Test
        @DisplayName("[Exception Path] Khóa ngoại hồ sơ chặn lúc xóa (hồ sơ xuất hiện sau khi kiểm tra) trả TEMPLATE_IN_USE")
        void foreignKeyRace() {
            when(templates.existsById("T")).thenReturn(true);
            when(records.existsByTemplateId("T")).thenReturn(false);
            org.mockito.Mockito.doThrow(new DataIntegrityViolationException("violates fk_hosobenhan_mauphieukham"))
                    .when(templates).deleteById("T");

            assertEquals(ErrorCode.TEMPLATE_IN_USE, thrown(() -> service.deleteTemplate("T")).getErrorCode());
        }

        @Test
        @DisplayName("[Exception Path] Lỗi toàn vẹn khác không bị nuốt")
        void otherIntegrityErrorRethrown() {
            when(templates.existsById("T")).thenReturn(true);
            when(records.existsByTemplateId("T")).thenReturn(false);
            org.mockito.Mockito.doThrow(new DataIntegrityViolationException("something else"))
                    .when(templates).deleteById("T");

            assertThrows(DataIntegrityViolationException.class, () -> service.deleteTemplate("T"));
        }
    }
    private static FormQuestion storedQuestion(String id, String type) {
        return FormQuestion.builder().questionId(id).sectionId(1L).content("H").questionType(type)
                .displayOrder(1).required(false).allowPhoto(false).build();
    }

    private static QuestionOption storedOption(long id, String question, String value) {
        return QuestionOption.builder().optionId(id).questionId(question).label("L" + value).value(value)
                .displayOrder((int) id).build();
    }

    private static UpdateOptionRequest optionElement(Long id, String value, int order) {
        return new UpdateOptionRequest(id, "Nhãn " + value, value, order, null, null, null);
    }

    @Nested
    @DisplayName("updateSection")
    class UpdateSectionTests {
        private FormSection stored() {
            return FormSection.builder().sectionId(1L).templateId("T").title("Cũ").displayOrder(3)
                    .required(true).filledBy("doctor").build();
        }

        @Test
        @DisplayName("[Happy Path] Chỉ đổi trường có gửi, cắt khoảng trắng tiêu đề, giữ nguyên các trường còn lại")
        void partial() {
            when(sections.lockForUpdate(1L)).thenReturn(Optional.of(stored()));
            when(sections.saveAndFlush(any(FormSection.class))).thenAnswer(i -> i.getArgument(0));
            UpdateSectionRequest request = new UpdateSectionRequest();
            request.setTitle("  Mới  ");

            var response = service.updateSection(1L, request);

            assertEquals("Mới", response.title());
            assertEquals(3, response.order());
            assertEquals(true, response.required());
            assertEquals("doctor", response.filledBy());
        }

        @Test
        @DisplayName("[Alternate Path] Body rỗng giữ nguyên mọi trường")
        void emptyBody() {
            when(sections.lockForUpdate(1L)).thenReturn(Optional.of(stored()));
            when(sections.saveAndFlush(any(FormSection.class))).thenAnswer(i -> i.getArgument(0));

            var response = service.updateSection(1L, new UpdateSectionRequest());

            assertEquals("Cũ", response.title());
            assertEquals("doctor", response.filledBy());
        }

        @Test
        @DisplayName("[Unhappy Path] null tường minh hoặc tiêu đề trống trả 400 trước khi khóa hay đọc dòng nào")
        void explicitNullAndBlank() {
            UpdateSectionRequest nullTitle = new UpdateSectionRequest();
            nullTitle.setTitle(null);
            UpdateSectionRequest nullOrder = new UpdateSectionRequest();
            nullOrder.setOrder(null);
            UpdateSectionRequest blank = new UpdateSectionRequest();
            blank.setTitle("   ");

            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE, thrown(() -> service.updateSection(1L, nullTitle)).getErrorCode());
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE, thrown(() -> service.updateSection(1L, nullOrder)).getErrorCode());
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE, thrown(() -> service.updateSection(1L, blank)).getErrorCode());
            verify(sections, never()).lockForUpdate(any());
        }

        @Test
        @DisplayName("[Unhappy Path] Không tìm thấy phần trả 404 và filled_by sai trả 400 sau khi đã tìm thấy")
        void notFoundAndBadFilledBy() {
            when(sections.lockForUpdate(2L)).thenReturn(Optional.empty());
            UpdateSectionRequest bad = new UpdateSectionRequest();
            bad.setFilledBy("nurse");
            assertEquals(ErrorCode.TEMPLATE_SECTION_NOT_FOUND, thrown(() -> service.updateSection(2L, bad)).getErrorCode());

            when(sections.lockForUpdate(1L)).thenReturn(Optional.of(stored()));
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE, thrown(() -> service.updateSection(1L, bad)).getErrorCode());
            verify(sections, never()).saveAndFlush(any());
        }

        @Test
        @DisplayName("[Exception Path] Hết thời gian chờ khóa trả 409 TEMPLATE_BUSY thay vì lỗi hệ thống")
        void lockFailure() {
            when(sections.lockForUpdate(1L)).thenThrow(new CannotAcquireLockException("lock timeout"));
            var thrown = thrown(() -> service.updateSection(1L, new UpdateSectionRequest()));
            assertEquals(ErrorCode.TEMPLATE_BUSY, thrown.getErrorCode());
        }
    }

    @Nested
    @DisplayName("deleteSection")
    class DeleteSectionTests {
        private void givenSection(String... questionIds) {
            FormSection section = section(1L, "T");
            when(sections.lockForUpdate(1L)).thenReturn(Optional.of(section));
            when(questions.lockBySectionForUpdate(1L)).thenReturn(
                    java.util.Arrays.stream(questionIds).map(id -> storedQuestion(id, "text")).toList());
        }

        @Test
        @DisplayName("[Happy Path] Phần không có câu trả lời và không có câu con ngoài phần thì được xóa")
        void deletes() {
            givenSection("A", "B");
            when(answers.existsByQuestionIdIn(List.of("A", "B"))).thenReturn(false);
            when(questions.findFirstByParentQuestionIdInAndSectionIdNotOrderByQuestionIdAsc(List.of("A", "B"), 1L))
                    .thenReturn(Optional.empty());

            service.deleteSection(1L);

            verify(sections).delete(any(FormSection.class));
            verify(sections).flush();
        }

        @Test
        @DisplayName("[Alternate Path] Phần rỗng không kiểm tra câu trả lời và vẫn xóa được")
        void emptySection() {
            givenSection();

            service.deleteSection(1L);

            verify(answers, never()).existsByQuestionIdIn(any());
            verify(sections).delete(any(FormSection.class));
        }

        @Test
        @DisplayName("[Unhappy Path] Không tìm thấy phần trả 404")
        void notFound() {
            when(sections.lockForUpdate(9L)).thenReturn(Optional.empty());
            assertEquals(ErrorCode.TEMPLATE_SECTION_NOT_FOUND, thrown(() -> service.deleteSection(9L)).getErrorCode());
        }

        @Test
        @DisplayName("[Unhappy Path] Có câu trả lời trả SECTION_HAS_ANSWERS, có câu con ngoài phần trả QUESTION_HAS_CHILDREN nêu tên câu con")
        void refusals() {
            givenSection("A");
            when(answers.existsByQuestionIdIn(List.of("A"))).thenReturn(true);
            assertEquals(ErrorCode.SECTION_HAS_ANSWERS, thrown(() -> service.deleteSection(1L)).getErrorCode());

            when(answers.existsByQuestionIdIn(List.of("A"))).thenReturn(false);
            when(questions.findFirstByParentQuestionIdInAndSectionIdNotOrderByQuestionIdAsc(List.of("A"), 1L))
                    .thenReturn(Optional.of(storedQuestion("CON", "text")));
            var children = thrown(() -> service.deleteSection(1L));
            assertEquals(ErrorCode.QUESTION_HAS_CHILDREN, children.getErrorCode());
            assertTrue(children.getCustomMessage().contains("CON"));
            verify(sections, never()).delete(any(FormSection.class));
        }

        @Test
        @DisplayName("[Exception Path] Khóa ngoại câu trả lời chặn lúc xóa (câu trả lời xuất hiện sau khi kiểm tra) trả SECTION_HAS_ANSWERS")
        void foreignKeyRace() {
            givenSection("A");
            when(questions.findFirstByParentQuestionIdInAndSectionIdNotOrderByQuestionIdAsc(any(), any()))
                    .thenReturn(Optional.empty());
            org.mockito.Mockito.doThrow(new DataIntegrityViolationException("violates fk_cautraloi_cauhoimauphieu"))
                    .when(sections).flush();

            assertEquals(ErrorCode.SECTION_HAS_ANSWERS, thrown(() -> service.deleteSection(1L)).getErrorCode());
        }
    }

    @Nested
    @DisplayName("deleteQuestion")
    class DeleteQuestionTests {
        @Test
        @DisplayName("[Happy Path] Câu hỏi không có câu trả lời và không có câu con thì được xóa")
        void deletes() {
            FormQuestion question = storedQuestion("Q1", "text");
            when(questions.lockForUpdate("Q1")).thenReturn(Optional.of(question));
            when(answers.existsByQuestionId("Q1")).thenReturn(false);
            when(questions.findFirstByParentQuestionIdInOrderByQuestionIdAsc(List.of("Q1"))).thenReturn(Optional.empty());

            service.deleteQuestion("Q1");

            verify(questions).delete(question);
            verify(questions).flush();
        }

        @Test
        @DisplayName("[Unhappy Path] Không tìm thấy trả 404")
        void notFound() {
            when(questions.lockForUpdate("X")).thenReturn(Optional.empty());
            assertEquals(ErrorCode.TEMPLATE_QUESTION_NOT_FOUND, thrown(() -> service.deleteQuestion("X")).getErrorCode());
        }

        @Test
        @DisplayName("[Unhappy Path] Đã có câu trả lời thắng lỗi còn câu con, còn câu con trả QUESTION_HAS_CHILDREN nêu tên câu con")
        void refusals() {
            when(questions.lockForUpdate("Q1")).thenReturn(Optional.of(storedQuestion("Q1", "text")));
            when(answers.existsByQuestionId("Q1")).thenReturn(true);
            assertEquals(ErrorCode.QUESTION_HAS_ANSWERS, thrown(() -> service.deleteQuestion("Q1")).getErrorCode());
            verify(questions, never()).findFirstByParentQuestionIdInOrderByQuestionIdAsc(any());

            when(answers.existsByQuestionId("Q1")).thenReturn(false);
            when(questions.findFirstByParentQuestionIdInOrderByQuestionIdAsc(List.of("Q1")))
                    .thenReturn(Optional.of(storedQuestion("CON", "text")));
            var children = thrown(() -> service.deleteQuestion("Q1"));
            assertEquals(ErrorCode.QUESTION_HAS_CHILDREN, children.getErrorCode());
            assertTrue(children.getCustomMessage().contains("CON"));
            verify(questions, never()).delete(any(FormQuestion.class));
        }

        @Test
        @DisplayName("[Exception Path] Khóa ngoại câu trả lời chặn lúc xóa trả QUESTION_HAS_ANSWERS, lỗi toàn vẹn khác không bị nuốt")
        void foreignKeyRace() {
            when(questions.lockForUpdate("Q1")).thenReturn(Optional.of(storedQuestion("Q1", "text")));
            when(questions.findFirstByParentQuestionIdInOrderByQuestionIdAsc(any())).thenReturn(Optional.empty());
            org.mockito.Mockito.doThrow(new DataIntegrityViolationException("violates fk_cautraloi_cauhoimauphieu"))
                    .doThrow(new DataIntegrityViolationException("something else"))
                    .when(questions).flush();

            assertEquals(ErrorCode.QUESTION_HAS_ANSWERS, thrown(() -> service.deleteQuestion("Q1")).getErrorCode());
            assertThrows(DataIntegrityViolationException.class, () -> service.deleteQuestion("Q1"));
        }
    }

    @Nested
    @DisplayName("updateQuestion")
    class UpdateQuestionTests {
        private FormQuestion given(String type, QuestionOption... stored) {
            FormQuestion question = storedQuestion("Q1", type);
            when(questions.lockForUpdate("Q1")).thenReturn(Optional.of(question));
            when(options.findByQuestionId("Q1")).thenReturn(new ArrayList<>(List.of(stored)));
            return question;
        }

        @Test
        @DisplayName("[Happy Path] Chỉ đổi nội dung, lựa chọn giữ nguyên và không ghi gì vào bảng lựa chọn")
        void textOnly() {
            FormQuestion question = given("radio", storedOption(1, "Q1", "A"), storedOption(2, "Q1", "B"));
            UpdateQuestionRequest request = new UpdateQuestionRequest();
            request.setQuestionText("  Mới  ");

            var response = service.updateQuestion("Q1", request);

            assertEquals("Mới", question.getContent());
            assertEquals("Mới", response.questionText());
            assertEquals(2, response.options().size());
            verify(options, never()).deleteAll(any());
            verify(options, never()).saveAllAndFlush(any());
        }

        @Test
        @DisplayName("[Alternate Path] null tường minh xóa cha, điều kiện, gợi ý và trợ giúp; chuỗi trống thành NULL")
        void clearsOptionalFields() {
            FormQuestion question = given("text");
            question.setParentQuestionId("P");
            question.setPlaceholder("g");
            question.setHelpText("h");
            question.setDisplayCondition(json.readTree("{\"a\":1}"));
            UpdateQuestionRequest request = new UpdateQuestionRequest();
            request.setParentQuestionId(null);
            request.setShowIfAnswer(null);
            request.setPlaceholder("  ");
            request.setHelpText(null);

            service.updateQuestion("Q1", request);

            assertNull(question.getParentQuestionId());
            assertNull(question.getDisplayCondition());
            assertNull(question.getPlaceholder());
            assertNull(question.getHelpText());
        }

        @Test
        @DisplayName("[Unhappy Path] null tường minh ở trường bắt buộc trả 400 mà không khóa dòng nào")
        void explicitNull() {
            for (String field : List.of("question_text", "type_question", "order", "is_required", "allow_image")) {
                UpdateQuestionRequest request = new UpdateQuestionRequest();
                switch (field) {
                    case "question_text" -> request.setQuestionText(null);
                    case "type_question" -> request.setTypeQuestion(null);
                    case "order" -> request.setOrder(null);
                    case "is_required" -> request.setRequired(null);
                    default -> request.setAllowImage(null);
                }
                assertEquals(ErrorCode.INVALID_PARAMETER_VALUE,
                        thrown(() -> service.updateQuestion("Q1", request)).getErrorCode());
            }
            verify(questions, never()).lockForUpdate(any());
        }

        @Test
        @DisplayName("[Unhappy Path] Không tìm thấy câu hỏi trả 404")
        void notFound() {
            when(questions.lockForUpdate("X")).thenReturn(Optional.empty());
            assertEquals(ErrorCode.TEMPLATE_QUESTION_NOT_FOUND,
                    thrown(() -> service.updateQuestion("X", new UpdateQuestionRequest())).getErrorCode());
        }

        @Test
        @DisplayName("[Unhappy Path] Đổi radio sang text mà không gửi options rỗng trả 400, trạng thái cuối được kiểm như ques01")
        void finalStateRules() {
            given("radio", storedOption(1, "Q1", "A"), storedOption(2, "Q1", "B"));
            UpdateQuestionRequest toText = new UpdateQuestionRequest();
            toText.setTypeQuestion("text");
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE, thrown(() -> service.updateQuestion("Q1", toText)).getErrorCode());

            UpdateQuestionRequest required = new UpdateQuestionRequest();
            required.setTypeQuestion("label");
            required.setRequired(true);
            required.setOptions(List.of());
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE, thrown(() -> service.updateQuestion("Q1", required)).getErrorCode());
        }

        @Test
        @DisplayName("[Unhappy Path] id lựa chọn không thuộc câu hỏi hoặc bị lặp trả 400")
        void optionIdOwnership() {
            given("radio", storedOption(1, "Q1", "A"), storedOption(2, "Q1", "B"));
            UpdateQuestionRequest foreign = new UpdateQuestionRequest();
            foreign.setOptions(List.of(optionElement(99L, "A", 1), optionElement(null, "B", 2)));
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE, thrown(() -> service.updateQuestion("Q1", foreign)).getErrorCode());

            UpdateQuestionRequest twice = new UpdateQuestionRequest();
            twice.setOptions(List.of(optionElement(1L, "A", 1), optionElement(1L, "B", 2)));
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE, thrown(() -> service.updateQuestion("Q1", twice)).getErrorCode());
        }

        @Test
        @DisplayName("[Unhappy Path] Câu hỏi đã trả lời không đổi được loại, không đổi được giá trị lựa chọn giữ lại")
        void answeredRules() {
            FormQuestion question = given("radio", storedOption(1, "Q1", "A"), storedOption(2, "Q1", "B"));
            when(answers.existsByQuestionId("Q1")).thenReturn(true);

            UpdateQuestionRequest type = new UpdateQuestionRequest();
            type.setTypeQuestion("checkbox");
            assertEquals(ErrorCode.QUESTION_HAS_ANSWERS, thrown(() -> service.updateQuestion("Q1", type)).getErrorCode());

            UpdateQuestionRequest value = new UpdateQuestionRequest();
            value.setQuestionText("Đổi");
            value.setOptions(List.of(optionElement(1L, "A", 1), optionElement(2L, "B2", 2)));
            assertEquals(ErrorCode.QUESTION_HAS_ANSWERS, thrown(() -> service.updateQuestion("Q1", value)).getErrorCode());
            assertEquals("H", question.getContent());
            assertEquals("radio", question.getQuestionType());
        }

        @Test
        @DisplayName("[Unhappy Path] Xóa lựa chọn đang được dùng trả OPTION_IN_USE nêu giá trị, lựa chọn chưa dùng thì xóa được")
        void removingChoices() {
            given("radio", storedOption(1, "Q1", "A"), storedOption(2, "Q1", "B"), storedOption(3, "Q1", "C"));
            when(answers.existsByQuestionId("Q1")).thenReturn(true);
            when(answers.findUsedOptionIds("Q1")).thenReturn(List.of(2L));
            UpdateQuestionRequest dropB = new UpdateQuestionRequest();
            dropB.setOptions(List.of(optionElement(1L, "A", 1), optionElement(3L, "C", 2)));

            var refused = thrown(() -> service.updateQuestion("Q1", dropB));
            assertEquals(ErrorCode.OPTION_IN_USE, refused.getErrorCode());
            assertTrue(refused.getCustomMessage().contains("B"));
            verify(options, never()).deleteAll(any());

            when(answers.findUsedOptionIds("Q1")).thenReturn(List.of());
            var ok = service.updateQuestion("Q1", dropB);
            assertEquals(2, ok.options().size());
            verify(options).deleteAll(any());
        }

        @Test
        @DisplayName("[Alternate Path] Hoán đổi giá trị hai lựa chọn: có dùng giá trị tạm trước khi gán giá trị cuối")
        void swapUsesTemporaryValues() {
            QuestionOption x = storedOption(1, "Q1", "x");
            QuestionOption y = storedOption(2, "Q1", "y");
            given("radio", x, y);
            when(answers.existsByQuestionId("Q1")).thenReturn(false);
            List<String> seenAtFlush = new ArrayList<>();
            org.mockito.Mockito.doAnswer(i -> {
                seenAtFlush.add(x.getValue() + "|" + y.getValue());
                return null;
            }).when(options).flush();
            UpdateQuestionRequest request = new UpdateQuestionRequest();
            request.setOptions(List.of(optionElement(1L, "y", 1), optionElement(2L, "x", 2)));

            var response = service.updateQuestion("Q1", request);

            assertTrue(seenAtFlush.stream().anyMatch(v -> v.startsWith("~tmp~") && v.contains("|~tmp~")), seenAtFlush.toString());
            assertEquals("y", x.getValue());
            assertEquals("x", y.getValue());
            assertEquals("y", response.options().get(0).optionValue());
        }

        @Test
        @DisplayName("[Unhappy Path] Cha là chính nó, ở mẫu khác hoặc tạo vòng lặp trả 400, cha không tồn tại trả 404")
        void parentRules() {
            FormQuestion question = given("text");
            when(questions.findTemplateIdByQuestionId("Q1")).thenReturn(Optional.of("T"));
            UpdateQuestionRequest self = new UpdateQuestionRequest();
            self.setParentQuestionId("Q1");
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE, thrown(() -> service.updateQuestion("Q1", self)).getErrorCode());

            UpdateQuestionRequest missing = new UpdateQuestionRequest();
            missing.setParentQuestionId("MISSING");
            when(questions.lockForShare("MISSING")).thenReturn(Optional.empty());
            assertEquals(ErrorCode.TEMPLATE_QUESTION_NOT_FOUND, thrown(() -> service.updateQuestion("Q1", missing)).getErrorCode());

            FormQuestion foreign = storedQuestion("F", "text");
            foreign.setSectionId(9L);
            when(questions.lockForShare("F")).thenReturn(Optional.of(foreign));
            when(sections.findById(9L)).thenReturn(Optional.of(section(9L, "OTHER")));
            UpdateQuestionRequest other = new UpdateQuestionRequest();
            other.setParentQuestionId("F");
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE, thrown(() -> service.updateQuestion("Q1", other)).getErrorCode());

            FormQuestion child = storedQuestion("C", "text");
            child.setParentQuestionId("Q1");
            when(questions.lockForShare("C")).thenReturn(Optional.of(child));
            when(sections.findById(1L)).thenReturn(Optional.of(section(1L, "T")));
            UpdateQuestionRequest loop = new UpdateQuestionRequest();
            loop.setParentQuestionId("C");
            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE, thrown(() -> service.updateQuestion("Q1", loop)).getErrorCode());
            assertNull(question.getParentQuestionId());
        }

        @Test
        @DisplayName("[Alternate Path] Cha hợp lệ được đặt sau khi khóa cả mẫu bằng advisory lock")
        void validParent() {
            FormQuestion question = given("text");
            when(questions.findTemplateIdByQuestionId("Q1")).thenReturn(Optional.of("T"));
            when(questions.lockForShare("P")).thenReturn(Optional.of(storedQuestion("P", "radio")));
            when(sections.findById(1L)).thenReturn(Optional.of(section(1L, "T")));
            UpdateQuestionRequest request = new UpdateQuestionRequest();
            request.setParentQuestionId(" P ");

            service.updateQuestion("Q1", request);

            assertEquals("P", question.getParentQuestionId());
            verify(locks).lockTemplate("T");
        }

        @Test
        @DisplayName("[Exception Path] Vi phạm khóa duy nhất giá trị lựa chọn khi ghi trả 400 báo trùng giá trị")
        void duplicateValueRace() {
            given("radio", storedOption(1, "Q1", "A"), storedOption(2, "Q1", "B"));
            when(answers.existsByQuestionId("Q1")).thenReturn(false);
            org.mockito.Mockito.doThrow(new DataIntegrityViolationException("violates uq_luachoncauhoi_cauhoi_gia_tri"))
                    .when(options).flush();
            UpdateQuestionRequest request = new UpdateQuestionRequest();
            request.setOptions(List.of(optionElement(1L, "A", 1), optionElement(2L, "B", 2)));

            assertEquals(ErrorCode.INVALID_PARAMETER_VALUE, thrown(() -> service.updateQuestion("Q1", request)).getErrorCode());
        }
    }
}

package com.example.drmayday.features.medicalrecord.controller;

import com.example.drmayday.common.dto.BaseResponse;
import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/medical-records")
@PreAuthorize("hasAnyRole('ADMIN','BAC_SI','BENH_NHAN')")
public class MedicalRecordClassificationController {
    private static final String ONSET_QUESTION = "Q_THOI_GIAN_KHOI_PHAT";
    private static final Question ONSET = new Question(ONSET_QUESTION,
            "Tình trạng nổi mày đay/phù mạch đã kéo dài bao lâu?", "radio",
            List.of(new Option(1, "Dưới 6 tuần", "CAP"), new Option(2, "Từ 6 tuần trở lên", "MAN")));

    public record Option(int id, @JsonProperty("option_text") String text, @JsonProperty("option_value") String value) {}
    public record Question(@JsonProperty("question_id") String id, @JsonProperty("question_text") String text,
                           @JsonProperty("type_question") String type, List<Option> options) {}
    public record Answer(@JsonProperty("question_id") String questionId, @JsonProperty("option_value") String value) {}
    public record ClassificationRequest(@NotNull(message = "2003") @Size(min = 1, max = 1, message = "2003")
                                        List<@NotNull(message = "2003") Answer> answers) {}
    public record Result(@JsonProperty("template_id") String templateId,
                         @JsonProperty("template_name") String templateName) {}

    @GetMapping("/classify-questions")
    public BaseResponse<List<Question>> questions() {
        return BaseResponse.ok(List.of(ONSET));
    }

    @PostMapping("/classify")
    public BaseResponse<Result> classify(@Valid @RequestBody ClassificationRequest request) {
        Answer answer = request.answers().getFirst();
        if (!ONSET_QUESTION.equals(answer.questionId())) throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE);
        return switch (answer.value()) {
            case "CAP" -> BaseResponse.ok(new Result("TMPL_URT_ACUTE", "Phiếu mày đay cấp"));
            case "MAN" -> BaseResponse.ok(new Result("TMPL_URT_CHRONIC", "Phiếu mày đay mạn"));
            case null, default -> throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE);
        };
    }
}

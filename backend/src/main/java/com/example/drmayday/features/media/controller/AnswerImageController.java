package com.example.drmayday.features.media.controller;

import com.example.drmayday.common.dto.BaseResponse;
import com.example.drmayday.features.media.dto.AnswerImageItemResponse;
import com.example.drmayday.features.media.dto.AnswerImageResponse;
import com.example.drmayday.features.media.dto.CreateAnswerImageRequest;
import com.example.drmayday.features.media.service.AnswerImageService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/answer-images")
public class AnswerImageController {

    private final AnswerImageService answerImageService;

    public AnswerImageController(AnswerImageService answerImageService) {
        this.answerImageService = answerImageService;
    }

    /**
     * MEDIA_CREATE_ANSWER_IMAGE - Attaches an uploaded image to a form answer.
     */
    @PostMapping
    @PreAuthorize("hasAnyRole('PATIENT','DOCTOR','ADMIN')")
    public ResponseEntity<BaseResponse<AnswerImageResponse>> createAnswerImage(
            @Valid @RequestBody CreateAnswerImageRequest request) {
        AnswerImageResponse response = answerImageService.createAnswerImage(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(BaseResponse.created(response));
    }

    /**
     * MEDIA_GET_ANSWER_IMAGES - Lists images attached to a specific form answer.
     */
    @GetMapping("/{answer_id}")
    @PreAuthorize("hasAnyRole('PATIENT','DOCTOR','ADMIN')")
    public ResponseEntity<BaseResponse<List<AnswerImageItemResponse>>> getAnswerImages(
            @PathVariable("answer_id") Long answerId) {
        return ResponseEntity.ok(BaseResponse.ok(answerImageService.getAnswerImages(answerId)));
    }

    /**
     * MEDIA_DELETE_ANSWER_IMAGE - Unlinks an image from a form answer without removing the shared attachment.
     */
    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('PATIENT','DOCTOR','ADMIN')")
    public ResponseEntity<BaseResponse<Void>> deleteAnswerImage(@PathVariable("id") Long answerImageId) {
        answerImageService.deleteAnswerImage(answerImageId);
        return ResponseEntity.ok(BaseResponse.success("Gỡ ảnh khỏi câu trả lời thành công", null));
    }
}

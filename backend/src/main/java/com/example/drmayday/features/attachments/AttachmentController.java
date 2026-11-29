package com.example.drmayday.features.attachments;

import com.example.drmayday.common.dto.BaseResponse;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1")
public class AttachmentController {
    private final AttachmentService attachments;

    public record LinkRequest(@JsonProperty("answer_id") @NotNull @Positive Long answerId,
                              @JsonProperty("attachment_id") @NotNull @Positive Long attachmentId,
                              @JsonProperty("option_value") String optionValue) {}

    @PostMapping(path = "/attachments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public BaseResponse<AttachmentService.Metadata> upload(@RequestParam("record_id") Long recordId,
            @RequestPart("file") MultipartFile file, @RequestParam(name = "phan_loai_muc_dich", required = false) String purpose,
            @RequestParam(name = "mo_ta_tep", required = false) String description) {
        return BaseResponse.created(attachments.upload(recordId, file, purpose, description));
    }

    @GetMapping("/attachments")
    public BaseResponse<List<AttachmentService.Metadata>> list(@RequestParam("record_id") Long recordId) {
        return BaseResponse.ok(attachments.list(recordId));
    }

    @GetMapping("/attachments/{id}/content")
    public ResponseEntity<byte[]> content(@PathVariable Long id) {
        var content = attachments.content(id);
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(content.mime()))
                .cacheControl(CacheControl.noStore()).header("X-Content-Type-Options", "nosniff").body(content.bytes());
    }

    @DeleteMapping("/attachments/{id}")
    public BaseResponse<Void> delete(@PathVariable Long id) {
        attachments.delete(id);
        return BaseResponse.ok();
    }

    @PostMapping("/answer-images")
    @ResponseStatus(HttpStatus.CREATED)
    public BaseResponse<AttachmentService.ImageLink> link(@Valid @RequestBody LinkRequest input) {
        return BaseResponse.created(attachments.link(input.answerId(), input.attachmentId(), input.optionValue()));
    }

    @GetMapping("/answer-images/{answerId}")
    public BaseResponse<List<AttachmentService.ImageLink>> links(@PathVariable Long answerId) {
        return BaseResponse.ok(attachments.links(answerId));
    }

    @DeleteMapping("/answer-images/{id}")
    public BaseResponse<Void> unlink(@PathVariable Long id) {
        attachments.unlink(id);
        return BaseResponse.ok();
    }
}

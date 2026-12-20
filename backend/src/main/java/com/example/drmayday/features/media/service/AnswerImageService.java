package com.example.drmayday.features.media.service;

import com.example.drmayday.features.media.dto.AnswerImageItemResponse;
import com.example.drmayday.features.media.dto.AnswerImageResponse;
import com.example.drmayday.features.media.dto.CreateAnswerImageRequest;

import java.util.List;

public interface AnswerImageService {

    /**
     * MEDIA_CREATE_ANSWER_IMAGE - Links an uploaded answer image attachment to an accessible form answer.
     */
    AnswerImageResponse createAnswerImage(CreateAnswerImageRequest request);

    /**
     * MEDIA_GET_ANSWER_IMAGES - Lists image links and attachment details attached to a form answer.
     */
    List<AnswerImageItemResponse> getAnswerImages(Long answerId);

    /**
     * MEDIA_DELETE_ANSWER_IMAGE - Unlinks an answer image without deleting the shared attachment or stored file.
     */
    void deleteAnswerImage(Long answerImageId);
}

package com.example.drmayday.features.screening.controller;

import com.example.drmayday.common.dto.BaseResponse;
import com.example.drmayday.features.screening.dto.RedFlagScreeningRequest;
import com.example.drmayday.features.screening.dto.RedFlagScreeningResponse;
import com.example.drmayday.features.screening.service.RedFlagScreeningService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class RedFlagScreeningController {
    private final RedFlagScreeningService screening;

    @PostMapping("/api/v1/screenings/red-flags")
    @ResponseStatus(HttpStatus.CREATED)
    public BaseResponse<RedFlagScreeningResponse> submit(@RequestBody RedFlagScreeningRequest request) {
        return BaseResponse.created(screening.submit(request));
    }
}

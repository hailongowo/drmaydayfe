package com.example.drmayday.features.medicalrecord.service;

import com.example.drmayday.features.medicalrecord.dto.PromsResponse;
import com.example.drmayday.features.medicalrecord.dto.UpsertPromsRequest;

public interface PromsService {

    PromsResponse upsertProms(UpsertPromsRequest request);

    PromsResponse getProms(Long examId);
}

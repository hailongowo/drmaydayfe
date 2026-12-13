package com.example.drmayday.features.auth.service;

import com.example.drmayday.features.auth.dto.RegisterPatientRequest;
import com.example.drmayday.features.auth.dto.RegisterPatientResponse;

public interface PatientRegistrationService {
    /**
     * AUTH_REGISTER_PATIENT - Self sign-up for patients: creates the person, patient profile and
     * account in one transaction; the role is always benh_nhan.
     */
    RegisterPatientResponse registerPatient(RegisterPatientRequest request);
}

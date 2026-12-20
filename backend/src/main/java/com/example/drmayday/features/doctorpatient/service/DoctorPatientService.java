package com.example.drmayday.features.doctorpatient.service;

import com.example.drmayday.features.doctorpatient.dto.DoctorPatientDetailResponse;
import com.example.drmayday.features.doctorpatient.dto.DoctorPatientPageResponse;

public interface DoctorPatientService {

    /**
     * DOCPAT_SEARCH_PATIENTS - Searches patients by full name or phone number for clinicians.
     */
    DoctorPatientPageResponse searchPatients(String query, int page, int pageSize);

    /**
     * DOCPAT_GET_PATIENT - Returns clinician-visible demographic and latest treatment dates for one patient.
     */
    DoctorPatientDetailResponse getPatientDetail(Long patientId);
}

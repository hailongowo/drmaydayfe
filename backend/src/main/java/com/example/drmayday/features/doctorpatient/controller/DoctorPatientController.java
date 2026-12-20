package com.example.drmayday.features.doctorpatient.controller;

import com.example.drmayday.common.dto.BaseResponse;
import com.example.drmayday.features.doctorpatient.dto.DoctorPatientDetailResponse;
import com.example.drmayday.features.doctorpatient.dto.DoctorPatientPageResponse;
import com.example.drmayday.features.doctorpatient.service.DoctorPatientService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/doctor/patients")
@PreAuthorize("hasAnyRole('DOCTOR','NURSE')")
public class DoctorPatientController {

    private final DoctorPatientService doctorPatientService;

    public DoctorPatientController(DoctorPatientService doctorPatientService) {
        this.doctorPatientService = doctorPatientService;
    }

    /**
     * DOCPAT_SEARCH_PATIENTS - Searches patients by name or phone number with pagination.
     */
    @GetMapping("/search")
    public ResponseEntity<BaseResponse<DoctorPatientPageResponse>> searchPatients(
            @RequestParam(name = "q", required = false) String q,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(name = "page_size", defaultValue = "20") int pageSize) {
        DoctorPatientPageResponse data = doctorPatientService.searchPatients(q, page, pageSize);
        return ResponseEntity.ok(BaseResponse.paged(data, page, data.items() == null || data.items().isEmpty()));
    }

    /**
     * DOCPAT_GET_PATIENT - Retrieves patient demographic details for doctors and nurses.
     */
    @GetMapping("/{patient_id}")
    public ResponseEntity<BaseResponse<DoctorPatientDetailResponse>> getPatientDetail(
            @PathVariable("patient_id") Long patientId) {
        return ResponseEntity.ok(BaseResponse.ok(doctorPatientService.getPatientDetail(patientId)));
    }
}

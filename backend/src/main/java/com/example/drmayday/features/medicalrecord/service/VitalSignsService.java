package com.example.drmayday.features.medicalrecord.service;

import com.example.drmayday.features.medicalrecord.dto.AddVitalSignsRequest;
import com.example.drmayday.features.medicalrecord.dto.VitalSignsResponse;
import java.util.List;
import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.SecurityUtils;
import com.example.drmayday.entity.MedicalRecord;
import com.example.drmayday.entity.MedicalVisit;
import com.example.drmayday.entity.VitalSign;
import com.example.drmayday.features.medicalrecord.dto.ExamDoctorResponse;
import com.example.drmayday.repository.MedicalRecordRepository;
import com.example.drmayday.repository.MedicalVisitRepository;
import com.example.drmayday.repository.PersonRepository;
import com.example.drmayday.repository.VitalSignRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Collections;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class VitalSignsService {


    private final MedicalVisitRepository medicalVisitRepository;
    private final MedicalRecordRepository medicalRecordRepository;
    private final VitalSignRepository vitalSignRepository;
    private final PersonRepository personRepository;
    private final MedicalRecordWriteGuard writeGuard;

    public VitalSignsService(MedicalVisitRepository medicalVisitRepository,
                                 MedicalRecordRepository medicalRecordRepository,
                                 VitalSignRepository vitalSignRepository,
                                 PersonRepository personRepository,
                                 MedicalRecordWriteGuard writeGuard) {
        this.medicalVisitRepository = medicalVisitRepository;
        this.medicalRecordRepository = medicalRecordRepository;
        this.vitalSignRepository = vitalSignRepository;
        this.personRepository = personRepository;
        this.writeGuard = writeGuard;
    }

    /** MEDICAL_RECORDS_ADD_VITAL_SIGNS - Adds an exam-linked measurement of vital signs and physical-organ findings for CAP monitoring or MAN examination. */
    @Transactional
    public VitalSignsResponse addVitalSigns(AddVitalSignsRequest req) {
        if (req == null || req.getExamId() == null || req.getExamId().isBlank()) {
            throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER, "Thiếu tham số bắt buộc: exam_id");
        }

        Long examIdLong;
        try {
            examIdLong = Long.parseLong(req.getExamId().trim());
        } catch (NumberFormatException e) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "exam_id phải là giá trị số");
        }

        if (!medicalVisitRepository.existsById(examIdLong)) {
            throw new AppException(ErrorCode.EXAM_NOT_FOUND, "Phiên khám không tìm thấy: " + examIdLong);
        }
        writeGuard.requireWriteAccessToExam(examIdLong);

        if (req.getMachLanPhut() != null && req.getMachLanPhut() <= 0) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "Mạch/phút phải là một giá trị dương");
        }
        if (req.getHuyetApTamThu() != null && req.getHuyetApTamThu() <= 0) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "Huyết áp tâm thu phải là một giá trị dương");
        }
        if (req.getHuyetApTamTruong() != null && req.getHuyetApTamTruong() <= 0) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "Huyết áp tâm trương phải là một giá trị dương");
        }
        if (req.getHuyetApTamThu() != null && req.getHuyetApTamTruong() != null
                && req.getHuyetApTamTruong() >= req.getHuyetApTamThu()) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "Huyết áp tâm trương phải nhỏ hơn Huyết áp tâm thu");
        }
        if (req.getNhipThoLanPhut() != null && req.getNhipThoLanPhut() <= 0) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "Nhịp thở/phút phải là một giá trị dương");
        }
        if (req.getSpo2PhanTram() != null) {
            if (req.getSpo2PhanTram().compareTo(BigDecimal.ZERO) < 0 || req.getSpo2PhanTram().compareTo(BigDecimal.valueOf(100)) > 0) {
                throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "spo2_phan_tram phải nằm trong khoảng từ 0 đến 100");
            }
        }
        if (Boolean.TRUE.equals(req.getCoBatThuongCoQuan())
                && (req.getBatThuongCoQuanGhiRo() == null || req.getBatThuongCoQuanGhiRo().isBlank())) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "bat_thuong_co_quan_ghi_ro là bắt buộc khi co_bat_thuong_co_quan=true");
        }

        VitalSign entity = VitalSign.builder()
                .medicalVisitId(examIdLong)
                .timestamp(req.getThoiDiemDo() != null ? req.getThoiDiemDo() : OffsetDateTime.now())
                .consciousness(req.getConsciousnessLevel())
                .temperature(req.getTemperature())
                .pulse(req.getMachLanPhut() != null ? BigDecimal.valueOf(req.getMachLanPhut()) : null)
                .systolicBloodPressure(req.getHuyetApTamThu() != null ? BigDecimal.valueOf(req.getHuyetApTamThu()) : null)
                .diastolicBloodPressure(req.getHuyetApTamTruong() != null ? BigDecimal.valueOf(req.getHuyetApTamTruong()) : null)
                .respiratoryRate(req.getNhipThoLanPhut() != null ? BigDecimal.valueOf(req.getNhipThoLanPhut()) : null)
                .oxygenSaturation(req.getSpo2PhanTram())
                .build();

        VitalSign saved = vitalSignRepository.save(entity);

        return mapToResponse(saved, personRepository.findFullNamesByIds(Collections.singletonList(saved.getPhysicianId())));
    }

    /** MEDICAL_RECORDS_GET_LIST_VITAL_SIGNS - Returns vital-signs and physical-examination entries for an exam, ordered by measurement time. */
    @Transactional(readOnly = true)
    public List<VitalSignsResponse> getListVitalSigns(String examId) {
        if (examId == null || examId.isBlank()) {
            throw new AppException(ErrorCode.MISSING_REQUIRED_PARAMETER, "Thiếu tham số bắt buộc: exam_id");
        }

        Long examIdLong;
        try {
            examIdLong = Long.parseLong(examId.trim());
        } catch (NumberFormatException e) {
            throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE, "exam_id phải là một giá trị số");
        }

        MedicalVisit visit = medicalVisitRepository.findById(examIdLong)
                .orElseThrow(() -> new AppException(ErrorCode.EXAM_NOT_FOUND, "Phiên khám không tìm thấy: " + examIdLong));

        // Verify ownership when the caller is a patient.
        if (SecurityUtils.hasRole("patient") && !SecurityUtils.hasRole("doctor") && !SecurityUtils.hasRole("admin")) {
            MedicalRecord record = medicalRecordRepository.findById(visit.getMedicalRecordId())
                    .orElseThrow(() -> new AppException(ErrorCode.RESOURCE_NOT_FOUND, "Hồ sơ bệnh án không tìm thấy"));

            if (!record.getPatientId().equals(SecurityUtils.getCurrentPersonId())) {
                throw new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA, "Không thể truy cập dữ liệu của người dùng khác");
            }
        }

        List<VitalSign> list = vitalSignRepository.findByMedicalVisitIdOrderByTimestampAsc(examIdLong);
        // One name lookup for all doctors in the list instead of one per entry.
        Map<Long, String> doctorNames = personRepository.findFullNamesByIds(
                list.stream()
                        .filter(entity -> entity != null)
                        .map(entity -> entity.getPhysicianId())
                        .filter(doctorId -> doctorId != null)
                        .toList());
        return list.stream().map(entity -> mapToResponse(entity, doctorNames)).collect(Collectors.toList());
    }

    private VitalSignsResponse mapToResponse(VitalSign entity, Map<Long, String> doctorNames) {
        Long doctorId = entity.getPhysicianId();
        return VitalSignsResponse.builder()
                .vitalSignId(entity.getVitalSignId())
                .examId(entity.getMedicalVisitId())
                .thoiDiemDo(entity.getTimestamp())
                .doctorId(doctorId)
                .doctor(doctorId == null ? null : ExamDoctorResponse.builder()
                        .doctorId(doctorId)
                        .doctorName(doctorNames.get(doctorId))
                        .build())
                .consciousnessLevel(entity.getConsciousness())
                .temperature(entity.getTemperature())
                .machLanPhut(entity.getPulse() != null ? entity.getPulse().intValue() : null)
                .huyetApTamThu(entity.getSystolicBloodPressure() != null ? entity.getSystolicBloodPressure().intValue() : null)
                .huyetApTamTruong(entity.getDiastolicBloodPressure() != null ? entity.getDiastolicBloodPressure().intValue() : null)
                .nhipThoLanPhut(entity.getRespiratoryRate() != null ? entity.getRespiratoryRate().intValue() : null)
                .spo2PhanTram(entity.getOxygenSaturation())
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }

}

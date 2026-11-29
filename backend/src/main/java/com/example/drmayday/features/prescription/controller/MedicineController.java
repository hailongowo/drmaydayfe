package com.example.drmayday.features.prescription.controller;

import com.example.drmayday.common.dto.BaseResponse;
import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.entity.Medication;
import com.example.drmayday.repository.MedicationRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Set;

@RestController
@RequestMapping("/api/v1/medicines")
@RequiredArgsConstructor
@Transactional
public class MedicineController {
    private static final String READ = "hasAnyRole('ADMIN','BAC_SI','BENH_NHAN')";
    private static final String WRITE = "hasRole('ADMIN')";
    private static final Set<String> GROUPS = Set.of("Khang histamine H1 TH2", "Sinh hoc/dich",
            "Uc che mien dich", "Corticosteroid toan than", "Khac");
    private final MedicationRepository medicines;
    private final JdbcClient db;

    @GetMapping
    @PreAuthorize(READ)
    public BaseResponse<List<Item>> list(@RequestParam(required = false) String nhom_dieu_tri) {
        if (nhom_dieu_tri != null) group(nhom_dieu_tri);
        return BaseResponse.success("OK", medicines.findAll(Sort.by("medicationName", "medicationId")).stream()
                .filter(medicine -> nhom_dieu_tri == null || nhom_dieu_tri.equals(medicine.getTreatmentGroup()))
                .map(Item::from).toList());
    }

    @GetMapping("/{code}")
    @PreAuthorize(READ)
    public BaseResponse<Item> get(@PathVariable String code) {
        return BaseResponse.success("OK", Item.from(find(code)));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(WRITE)
    public BaseResponse<Item> create(@Valid @RequestBody Create input) {
        String code = input.ma_thuoc().trim();
        String group = group(input.nhom_dieu_tri());
        int inserted = db.sql("""
                INSERT INTO public.thuoc (ma_thuoc, ten_thuoc, hoat_chat, nhom_dieu_tri)
                VALUES (:code, :name, :ingredient, :group) ON CONFLICT (ma_thuoc) DO NOTHING
                """).param("code", code).param("name", input.ten_thuoc().trim())
                .param("ingredient", input.hoat_chat()).param("group", group).update();
        if (inserted == 0) throw new AppException(ErrorCode.CLINICAL_CATALOG_CONFLICT);
        return BaseResponse.created("OK", Item.from(find(code)));
    }

    @PutMapping("/{code}")
    @PreAuthorize(WRITE)
    public BaseResponse<Item> update(@PathVariable String code, @Valid @RequestBody Update input) {
        var medicine = find(code);
        medicine.setMedicationName(input.ten_thuoc().trim());
        medicine.setActiveIngredient(input.hoat_chat());
        medicine.setTreatmentGroup(group(input.nhom_dieu_tri()));
        medicine.setUpdatedAt(OffsetDateTime.now());
        return BaseResponse.success("OK", Item.from(medicines.saveAndFlush(medicine)));
    }

    @DeleteMapping("/{code}")
    @PreAuthorize(WRITE)
    public BaseResponse<Void> delete(@PathVariable String code) {
        try {
            medicines.delete(find(code));
            medicines.flush();
        } catch (DataIntegrityViolationException exception) {
            throw new AppException(ErrorCode.CLINICAL_CATALOG_CONFLICT);
        }
        return BaseResponse.success("OK", null);
    }

    private Medication find(String code) {
        return medicines.findById(code.trim()).orElseThrow(() -> new AppException(ErrorCode.RESOURCE_NOT_FOUND));
    }

    private static String group(String value) {
        if (value == null) return "Khac";
        if (!GROUPS.contains(value)) throw new AppException(ErrorCode.INVALID_PARAMETER_VALUE);
        return value;
    }

    public record Create(@NotBlank @Size(max = 50) String ma_thuoc, @NotBlank @Size(max = 255) String ten_thuoc,
                         @Size(max = 255) String hoat_chat, String nhom_dieu_tri) {}
    public record Update(@NotBlank @Size(max = 255) String ten_thuoc,
                         @Size(max = 255) String hoat_chat, String nhom_dieu_tri) {}
    public record Item(String ma_thuoc, String ten_thuoc, String hoat_chat, String nhom_dieu_tri,
                       OffsetDateTime thoi_diem_tao, OffsetDateTime thoi_diem_cap_nhat) {
        static Item from(Medication medicine) {
            return new Item(medicine.getMedicationId(), medicine.getMedicationName(), medicine.getActiveIngredient(),
                    medicine.getTreatmentGroup(), medicine.getCreatedAt(), medicine.getUpdatedAt());
        }
    }
}

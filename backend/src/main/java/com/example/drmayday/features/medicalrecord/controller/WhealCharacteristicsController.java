package com.example.drmayday.features.medicalrecord.controller;

import com.example.drmayday.common.dto.BaseResponse;
import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.entity.WhealFeature;
import com.example.drmayday.repository.WhealFeatureRepository;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/wheal-characteristics")
@RequiredArgsConstructor
public class WhealCharacteristicsController {
    private final WhealFeatureRepository features;

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN','BAC_SI','BENH_NHAN')")
    public BaseResponse<List<Item>> list() {
        return BaseResponse.success("OK", features.findAll(Sort.by("name")).stream()
                .map(Item::from).toList());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('ADMIN')")
    public BaseResponse<Item> create(@Valid @RequestBody Input input) {
        return BaseResponse.created("OK", save(new WhealFeature(), input));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public BaseResponse<Item> update(@PathVariable Long id, @Valid @RequestBody Input input) {
        return BaseResponse.success("OK", save(find(id), input));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public BaseResponse<Void> delete(@PathVariable Long id) {
        try {
            features.delete(find(id));
            features.flush();
        } catch (DataIntegrityViolationException exception) {
            throw new AppException(ErrorCode.CLINICAL_CATALOG_CONFLICT);
        }
        return BaseResponse.success("OK", null);
    }

    private Item save(WhealFeature feature, Input input) {
        feature.setName(input.name().trim());
        feature.setDescription(input.description());
        try {
            return Item.from(features.saveAndFlush(feature));
        } catch (DataIntegrityViolationException exception) {
            throw new AppException(ErrorCode.CLINICAL_CATALOG_CONFLICT);
        }
    }

    private WhealFeature find(Long id) {
        return features.findById(id).orElseThrow(() -> new AppException(ErrorCode.RESOURCE_NOT_FOUND));
    }

    public record Input(@JsonProperty("ten_dac_diem") @NotBlank @Size(max = 150) String name,
                        @JsonProperty("mo_ta") String description) {}

    public record Item(@JsonProperty("ma_dac_diem_san_phu") Long id,
                       @JsonProperty("ten_dac_diem") String name,
                       @JsonProperty("mo_ta") String description) {
        static Item from(WhealFeature feature) {
            return new Item(feature.getWhealFeatureId(), feature.getName(), feature.getDescription());
        }
    }
}

package com.example.drmayday.features.lab.controller;

import com.example.drmayday.common.dto.BaseResponse;
import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.common.security.ClinicalAccess;
import com.example.drmayday.common.security.SecurityUtils;
import com.example.drmayday.repository.MedicalRecordRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.OffsetDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/v1/lab-requests")
@RequiredArgsConstructor
public class LabRequestController {
    private final MedicalRecordRepository records;
    private final ClinicalAccess access;
    private final JdbcClient db;

    @PostMapping
    @PreAuthorize("hasRole('BAC_SI')")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public BaseResponse<Order> create(@Valid @RequestBody Input input) {
        Long recordId = Long.valueOf(input.medical_record_id());
        var record = records.findById(recordId)
                .orElseThrow(() -> new AppException(ErrorCode.MEDICAL_RECORD_NOT_FOUND));
        Long accountId = SecurityUtils.getCurrentUserId();
        access.requireRecordWrite(record);
        if (!accountId.equals(record.getAssignedDoctorId())) {
            throw new AppException(ErrorCode.CANNOT_ACCESS_ANOTHER_USER_DATA);
        }
        Long id = db.sql("""
                INSERT INTO public.lab_request (record_id, requested_by, note)
                VALUES (?, ?, ?) RETURNING id
                """).params(recordId, accountId, clean(input.note())).query(Long.class).single();
        for (ItemInput item : input.items()) {
            db.sql("""
                    INSERT INTO public.lab_request_item (request_id, test_name, description)
                    VALUES (?, ?, ?)
                    """).params(id, item.test_name().trim(), clean(item.description())).update();
        }
        return BaseResponse.created("OK", readOrders(recordId, id).getFirst());
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('BAC_SI','ADMIN','BENH_NHAN')")
    @Transactional(readOnly = true)
    public BaseResponse<List<Order>> list(@RequestParam Long medical_record_id) {
        var record = records.findById(medical_record_id)
                .orElseThrow(() -> new AppException(ErrorCode.MEDICAL_RECORD_NOT_FOUND));
        access.requireRecordRead(record);
        return BaseResponse.success("OK", readOrders(medical_record_id, null));
    }

    private List<Order> readOrders(Long recordId, Long orderId) {
        var query = db.sql("""
                SELECT id, requested_by, note, created_at
                FROM public.lab_request
                WHERE record_id = :record AND (:id IS NULL OR id = :id)
                ORDER BY id DESC
                """).param("record", recordId).param("id", orderId, java.sql.Types.BIGINT);
        var orders = query.query((rs, row) -> new Header(rs.getLong("id"), rs.getString("requested_by"),
                rs.getString("note"), rs.getObject("created_at", OffsetDateTime.class))).list();
        return orders.stream().map(order -> new Order(order.id().toString(), recordId.toString(),
                order.requestedBy(), "pending", order.note(), db.sql("""
                    SELECT id, test_name, description FROM public.lab_request_item WHERE request_id = ? ORDER BY id
                    """).param(order.id()).query((rs, row) -> new Item(rs.getString("id"),
                    rs.getString("test_name"), rs.getString("description"))).list(), order.createdAt())).toList();
    }

    private static String clean(String value) { return value == null ? "" : value.trim(); }

    public record Input(@NotBlank @Pattern(regexp = "[1-9][0-9]{0,17}") String medical_record_id,
                        @Size(max = 4000) String note,
                        @NotEmpty @Size(max = 50) List<@NotNull @Valid ItemInput> items) {}
    public record ItemInput(@NotBlank @Size(max = 200) String test_name, @Size(max = 4000) String description) {}
    public record Item(String id, String test_name, String description) {}
    private record Header(Long id, String requestedBy, String note, OffsetDateTime createdAt) {}
    public record Order(String id, String medical_record_id, String requested_by, String status, String note,
                        List<Item> items, OffsetDateTime created_at) {}
}

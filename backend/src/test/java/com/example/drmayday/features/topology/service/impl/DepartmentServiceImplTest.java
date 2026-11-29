package com.example.drmayday.features.topology.service.impl;

import com.example.drmayday.common.exception.AppException;
import com.example.drmayday.common.exception.ErrorCode;
import com.example.drmayday.entity.Branch;
import com.example.drmayday.entity.Department;
import com.example.drmayday.features.topology.dto.DepartmentRequest;
import com.example.drmayday.repository.BranchRepository;
import com.example.drmayday.repository.ClinicRoomRepository;
import com.example.drmayday.repository.DepartmentRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;

import java.sql.SQLException;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class DepartmentServiceImplTest {
    @Mock DepartmentRepository departments;
    @Mock BranchRepository branches;
    @Mock ClinicRoomRepository rooms;

    private DepartmentServiceImpl service;
    private final Department department = Department.builder()
            .departmentId(21L).branchId(7L).name("QA Department").description("").build();

    @BeforeEach
    void setup() {
        service = new DepartmentServiceImpl(departments, branches, rooms);
    }

    @Test
    void createStoresTrimmedValuesAndReturnsStringIds() {
        when(branches.findById(7L)).thenReturn(Optional.of(Branch.builder().active(true).build()));
        when(departments.saveAndFlush(any(Department.class))).thenAnswer(call -> {
            Department created = call.getArgument(0);
            created.setDepartmentId(21L);
            return created;
        });

        var response = service.createDepartment(new DepartmentRequest("7", " QA Department ", " QA "));
        assertThat(response.departmentId()).isEqualTo("21");
        assertThat(response.branchId()).isEqualTo("7");
        assertThat(response.name()).isEqualTo("QA Department");
        assertThat(response.description()).isEqualTo("QA");
    }

    @Test
    void inactiveBranchRejectsCreate() {
        when(branches.findById(7L)).thenReturn(Optional.of(Branch.builder().active(false).build()));
        assertThatExceptionOfType(AppException.class)
                .isThrownBy(() -> service.createDepartment(new DepartmentRequest("7", "QA", null)))
                .satisfies(error -> assertThat(error.getErrorCode()).isEqualTo(ErrorCode.BRANCH_INACTIVE));
        verifyNoInteractions(departments);
    }

    @Test
    void listFiltersByBranchAndDetailUsesDepartmentId() {
        when(branches.existsById(7L)).thenReturn(true);
        when(departments.findAllByBranchIdOrderByDepartmentIdAsc(7L)).thenReturn(List.of(department));
        when(departments.findById(21L)).thenReturn(Optional.of(department));

        assertThat(service.getListDepartments(7L)).containsExactly(service.getDepartmentDetails("21"));
    }

    @Test
    void editMapsDuplicateNamesFromDatabase() {
        when(departments.findByIdForUpdate(21L)).thenReturn(Optional.of(department));
        when(departments.saveAndFlush(department)).thenThrow(new DataIntegrityViolationException(
                "duplicate", new SQLException("unique", "23505")));

        assertThatExceptionOfType(AppException.class)
                .isThrownBy(() -> service.editDepartment("21", new DepartmentRequest("7", "QA", null)))
                .satisfies(error -> assertThat(error.getErrorCode()).isEqualTo(ErrorCode.DEPARTMENT_NAME_ALREADY_EXISTS));
    }

    @Test
    void movingADepartmentWithRoomsIsRejected() {
        when(departments.findByIdForUpdate(21L)).thenReturn(Optional.of(department));
        when(branches.findById(8L)).thenReturn(Optional.of(Branch.builder().active(true).build()));
        when(rooms.existsByDepartmentId(21L)).thenReturn(true);

        assertThatExceptionOfType(AppException.class)
                .isThrownBy(() -> service.editDepartment("21", new DepartmentRequest("8", "QA", null)))
                .satisfies(error -> assertThat(error.getErrorCode()).isEqualTo(ErrorCode.DEPARTMENT_HAS_ROOMS));
        assertThat(department.getBranchId()).isEqualTo(7L);
        verify(departments, never()).saveAndFlush(any());
    }

    @Test
    void deleteLocksAndRemovesDepartmentOnly() {
        when(departments.findByIdForUpdate(21L)).thenReturn(Optional.of(department));
        service.deleteDepartment("21");
        verify(departments).delete(department);
        verifyNoInteractions(rooms);
    }
}

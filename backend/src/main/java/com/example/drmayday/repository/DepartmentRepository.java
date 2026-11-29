package com.example.drmayday.repository;

import com.example.drmayday.entity.Department;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface DepartmentRepository extends JpaRepository<Department, Long> {
    List<Department> findAllByOrderByDepartmentIdAsc();

    List<Department> findAllByBranchIdOrderByDepartmentIdAsc(Long branchId);

    boolean existsByBranchId(Long branchId);

    // Conflicts with the composite FK's KEY SHARE lock during room assignment.
    @Query(value = "select * from khoa where ma_khoa = :id for update", nativeQuery = true)
    Optional<Department> findByIdForUpdate(@Param("id") Long id);
}

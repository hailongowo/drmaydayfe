package com.example.drmayday.repository;

import com.example.drmayday.entity.Employee;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface EmployeeRepository extends JpaRepository<Employee, Long> {
    boolean existsByBranchId(Long branchId);

    @Query(value = """
            SELECT e FROM Employee e
            JOIN FETCH e.person p
            JOIN FETCH e.branch b
            WHERE (:branchId IS NULL OR e.branchId = :branchId)
              AND (cast(:keyword as String) IS NULL
                OR LOWER(p.fullName) LIKE LOWER(CONCAT('%', cast(:keyword as String), '%'))
                OR p.phoneNumber LIKE CONCAT('%', cast(:keyword as String), '%'))
            """,
            countQuery = """
            SELECT COUNT(e) FROM Employee e
            JOIN e.person p
            JOIN e.branch b
            WHERE (:branchId IS NULL OR e.branchId = :branchId)
              AND (cast(:keyword as String) IS NULL
                OR LOWER(p.fullName) LIKE LOWER(CONCAT('%', cast(:keyword as String), '%'))
                OR p.phoneNumber LIKE CONCAT('%', cast(:keyword as String), '%'))
            """)
    Page<Employee> searchAdminEmployees(
            @Param("branchId") Long branchId,
            @Param("keyword") String keyword,
            Pageable pageable);
}

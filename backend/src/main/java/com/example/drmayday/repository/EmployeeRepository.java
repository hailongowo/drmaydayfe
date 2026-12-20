package com.example.drmayday.repository;

import com.example.drmayday.common.util.LikePatternUtils;
import com.example.drmayday.entity.Employee;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface EmployeeRepository extends JpaRepository<Employee, Long> {
    boolean existsByBranchId(Long branchId);

    default Page<Employee> searchAdminEmployees(Long branchId, String keyword, Pageable pageable) {
        String pattern = LikePatternUtils.toLowerContainsPattern(keyword);
        if (pattern == null) {
            return findAdminEmployeesWithoutKeyword(branchId, pageable);
        }
        return findAdminEmployeesByKeyword(branchId, pattern, pageable);
    }

    @Query(value = """
            SELECT e FROM Employee e
            JOIN FETCH e.person p
            JOIN FETCH e.branch b
            WHERE (:branchId IS NULL OR e.branchId = :branchId)
            """,
            countQuery = """
            SELECT COUNT(e) FROM Employee e
            JOIN e.person p
            JOIN e.branch b
            WHERE (:branchId IS NULL OR e.branchId = :branchId)
            """)
    Page<Employee> findAdminEmployeesWithoutKeyword(
            @Param("branchId") Long branchId,
            Pageable pageable);

    @Query(value = """
            SELECT e FROM Employee e
            JOIN FETCH e.person p
            JOIN FETCH e.branch b
            WHERE (:branchId IS NULL OR e.branchId = :branchId)
              AND (LOWER(p.fullName) LIKE :keywordPattern ESCAPE '\\'
                OR LOWER(p.phoneNumber) LIKE :keywordPattern ESCAPE '\\')
            """,
            countQuery = """
            SELECT COUNT(e) FROM Employee e
            JOIN e.person p
            JOIN e.branch b
            WHERE (:branchId IS NULL OR e.branchId = :branchId)
              AND (LOWER(p.fullName) LIKE :keywordPattern ESCAPE '\\'
                OR LOWER(p.phoneNumber) LIKE :keywordPattern ESCAPE '\\')
            """)
    Page<Employee> findAdminEmployeesByKeyword(
            @Param("branchId") Long branchId,
            @Param("keywordPattern") String keywordPattern,
            Pageable pageable);
}

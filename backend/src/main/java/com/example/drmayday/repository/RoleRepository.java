package com.example.drmayday.repository;

import com.example.drmayday.entity.Role;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface RoleRepository extends JpaRepository<Role, Long> {
    Optional<Role> findByName(String name);

    boolean existsByName(String name);

    @Query("""
            SELECT role FROM Role role
            WHERE cast(:keyword as String) IS NULL
               OR LOWER(role.name) LIKE LOWER(CONCAT('%', cast(:keyword as String), '%'))
               OR LOWER(role.displayName) LIKE LOWER(CONCAT('%', cast(:keyword as String), '%'))
            """)
    Page<Role> searchRoles(@Param("keyword") String keyword, Pageable pageable);
}

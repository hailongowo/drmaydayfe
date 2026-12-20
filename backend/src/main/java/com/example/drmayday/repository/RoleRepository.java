package com.example.drmayday.repository;

import com.example.drmayday.common.util.LikePatternUtils;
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

    default Page<Role> searchRoles(String keyword, Pageable pageable) {
        String pattern = LikePatternUtils.toLowerContainsPattern(keyword);
        if (pattern == null) {
            return findAll(pageable);
        }
        return findRolesByKeyword(pattern, pageable);
    }

    @Query("""
            SELECT role FROM Role role
            WHERE LOWER(role.name) LIKE :keywordPattern ESCAPE '\\'
               OR LOWER(role.displayName) LIKE :keywordPattern ESCAPE '\\'
            """)
    Page<Role> findRolesByKeyword(@Param("keywordPattern") String keywordPattern, Pageable pageable);
}

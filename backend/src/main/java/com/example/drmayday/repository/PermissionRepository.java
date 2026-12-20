package com.example.drmayday.repository;

import com.example.drmayday.common.util.LikePatternUtils;
import com.example.drmayday.entity.Permission;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

public interface PermissionRepository extends JpaRepository<Permission, Long>, JpaSpecificationExecutor<Permission> {
    Optional<Permission> findByName(String name);

    boolean existsByName(String name);

    default Page<Permission> searchPermissions(String permissionGroup, String keyword, Pageable pageable) {
        String normalizedGroup = (permissionGroup == null || permissionGroup.isBlank())
                ? null
                : permissionGroup.trim().toLowerCase(Locale.ROOT);
        String keywordPattern = LikePatternUtils.toLowerContainsPattern(keyword);

        Specification<Permission> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (normalizedGroup != null) {
                predicates.add(cb.equal(cb.lower(root.get("permissionGroup")), normalizedGroup));
            }
            if (keywordPattern != null) {
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("name")), keywordPattern, LikePatternUtils.ESCAPE_CHAR),
                        cb.like(cb.lower(cb.coalesce(root.get("description"), "")),
                                keywordPattern, LikePatternUtils.ESCAPE_CHAR)
                ));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
        return findAll(spec, pageable);
    }
}

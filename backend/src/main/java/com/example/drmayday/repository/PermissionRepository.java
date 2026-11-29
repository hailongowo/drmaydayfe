package com.example.drmayday.repository;

import com.example.drmayday.entity.Permission;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface PermissionRepository extends JpaRepository<Permission, Long> {
    Optional<Permission> findByName(String name);
    boolean existsByName(String name);
    boolean existsByNameIgnoreCase(String name);
}

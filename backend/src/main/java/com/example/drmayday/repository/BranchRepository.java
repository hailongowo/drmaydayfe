package com.example.drmayday.repository;

import com.example.drmayday.entity.Branch;
import org.springframework.data.jpa.repository.JpaRepository;

import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.Optional;

public interface BranchRepository extends JpaRepository<Branch, Long> {
    Optional<Branch> findFirstByOrderByBranchIdAsc();

    // Serialize deletions before counting so concurrent deletes cannot remove the final branch.
    @Modifying
    @Query(value = "lock table chinhanh in share row exclusive mode", nativeQuery = true)
    void lockForDeletion();
}

package com.example.drmayday.repository;

import com.example.drmayday.entity.Person;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface PersonRepository extends JpaRepository<Person, Long> {
    Optional<Person> findByPhoneNumber(String phoneNumber);

    boolean existsByPhoneNumber(String phoneNumber);

    @Query("""
            SELECT p FROM Person p
            WHERE (cast(:keyword as String) IS NULL
                OR LOWER(p.fullName) LIKE LOWER(CONCAT('%', cast(:keyword as String), '%'))
                OR p.phoneNumber LIKE CONCAT('%', cast(:keyword as String), '%'))
            """)
    Page<Person> searchAdminPersons(@Param("keyword") String keyword, Pageable pageable);
}

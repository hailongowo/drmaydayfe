package com.example.drmayday.repository;

import com.example.drmayday.common.util.LikePatternUtils;
import com.example.drmayday.entity.Person;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.stream.Collectors;

public interface PersonRepository extends JpaRepository<Person, Long> {
    Optional<Person> findByPhoneNumber(String phoneNumber);

    boolean existsByPhoneNumber(String phoneNumber);

    default Page<Person> searchAdminPersons(String keyword, Pageable pageable) {
        String pattern = LikePatternUtils.toLowerContainsPattern(keyword);
        if (pattern == null) {
            return findAll(pageable);
        }
        return findAdminPersonsByKeyword(pattern, pageable);
    }

    @Query("""
            SELECT p FROM Person p
            WHERE LOWER(p.fullName) LIKE :keywordPattern ESCAPE '\\'
               OR LOWER(p.phoneNumber) LIKE :keywordPattern ESCAPE '\\'
            """)
    Page<Person> findAdminPersonsByKeyword(@Param("keywordPattern") String keywordPattern, Pageable pageable);

    /** Lightweight projection used to resolve display names for person/staff IDs. */
    interface PersonNameView {
        Long getPersonId();

        String getFullName();
    }

    @Query("SELECT p.personId AS personId, p.fullName AS fullName FROM Person p WHERE p.personId IN :ids")
    List<PersonNameView> findNamesByPersonIdIn(@Param("ids") Collection<Long> ids);

    /**
     * Resolves full names for the given person IDs in a single query. Staff and doctor IDs
     * (nhanvien.ma_nhan_vien) share the person ID, so this also resolves doctor names.
     * Null IDs are ignored; unknown IDs are absent from the result.
     */
    default Map<Long, String> findFullNamesByIds(Collection<Long> ids) {
        List<Long> distinctIds = ids.stream().filter(Objects::nonNull).distinct().toList();
        if (distinctIds.isEmpty()) {
            return Map.of();
        }
        return findNamesByPersonIdIn(distinctIds).stream()
                .filter(view -> view.getPersonId() != null && view.getFullName() != null)
                .collect(Collectors.toMap(view -> view.getPersonId(), view -> view.getFullName(), (a, b) -> a));
    }
}

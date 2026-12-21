package com.example.drmayday.repository;

import com.example.drmayday.common.util.LikePatternUtils;
import com.example.drmayday.entity.UserAccount;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface UserAccountRepository extends JpaRepository<UserAccount, Long> {
    /**
     * Load the account's person and role together with the account. Callers of
     * this lookup use both associations after the repository transaction has
     * ended (for example, profile/admin flows), so leaving them lazy here can
     * cause LazyInitializationException.
     */
    @EntityGraph(attributePaths = {"person", "role"})
    Optional<UserAccount> findByUsername(String username);

    @EntityGraph(attributePaths = {"person", "role"})
    Optional<UserAccount> findByPerson_PhoneNumber(String phoneNumber);

    boolean existsByUsername(String username);

    boolean existsByUsernameIgnoreCase(String username);

    boolean existsByUsernameIgnoreCaseAndAccountIdNot(String username, Long accountId);

    boolean existsByPerson_PersonId(Long personId);

    @Query("SELECT u.accountId FROM UserAccount u WHERE u.person.personId = :personId")
    Optional<Long> findAccountIdByPersonId(@Param("personId") Long personId);

    boolean existsByPerson_PhoneNumber(String phoneNumber);

    @Override
    @EntityGraph(attributePaths = {"person", "role"})
    Optional<UserAccount> findById(Long accountId);

    default Page<UserAccount> searchAdminUsers(
            String keyword,
            Long roleId,
            Boolean active,
            Pageable pageable) {
        String pattern = LikePatternUtils.toLowerContainsPattern(keyword);
        if (pattern == null) {
            return findAdminUsersWithoutKeyword(roleId, active, pageable);
        }
        return findAdminUsersByKeyword(pattern, roleId, active, pageable);
    }

    @Query(value = """
            SELECT u FROM UserAccount u
            JOIN FETCH u.person p
            JOIN FETCH u.role r
            WHERE (:roleId IS NULL OR r.roleId = :roleId)
              AND (:active IS NULL OR u.active = :active)
            """,
            countQuery = """
            SELECT COUNT(u) FROM UserAccount u
            JOIN u.person p
            JOIN u.role r
            WHERE (:roleId IS NULL OR r.roleId = :roleId)
              AND (:active IS NULL OR u.active = :active)
            """)
    Page<UserAccount> findAdminUsersWithoutKeyword(
            @Param("roleId") Long roleId,
            @Param("active") Boolean active,
            Pageable pageable);

    @Query(value = """
            SELECT u FROM UserAccount u
            JOIN FETCH u.person p
            JOIN FETCH u.role r
            WHERE (LOWER(u.username) LIKE :keywordPattern ESCAPE '\\'
                OR LOWER(p.fullName) LIKE :keywordPattern ESCAPE '\\'
                OR LOWER(p.phoneNumber) LIKE :keywordPattern ESCAPE '\\')
              AND (:roleId IS NULL OR r.roleId = :roleId)
              AND (:active IS NULL OR u.active = :active)
            """,
            countQuery = """
            SELECT COUNT(u) FROM UserAccount u
            JOIN u.person p
            JOIN u.role r
            WHERE (LOWER(u.username) LIKE :keywordPattern ESCAPE '\\'
                OR LOWER(p.fullName) LIKE :keywordPattern ESCAPE '\\'
                OR LOWER(p.phoneNumber) LIKE :keywordPattern ESCAPE '\\')
              AND (:roleId IS NULL OR r.roleId = :roleId)
              AND (:active IS NULL OR u.active = :active)
            """)
    Page<UserAccount> findAdminUsersByKeyword(
            @Param("keywordPattern") String keywordPattern,
            @Param("roleId") Long roleId,
            @Param("active") Boolean active,
            Pageable pageable);

}

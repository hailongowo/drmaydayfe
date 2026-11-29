package com.example.drmayday.repository;

import com.example.drmayday.entity.UserAccount;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface UserAccountRepository extends JpaRepository<UserAccount, Long> {
    String PATIENT_DIRECTORY_FILTER = """
            FROM taikhoan a
            JOIN nguoi p ON p.ma_nguoi = a.ma_nguoi
            JOIN benhnhan patient ON patient.ma_benh_nhan = p.ma_nguoi
            JOIN vaitro r ON r.ma_vai_tro = a.ma_vai_tro
            WHERE r.ten_vai_tro = 'benh_nhan'
              AND (:keyword = '' OR strpos(lower(unaccent(p.ho_ten)), lower(unaccent(:keyword))) > 0
                OR strpos(p.so_dien_thoai, :keyword) > 0)
              AND (:gender = '' OR p.gioi_tinh = :gender)
              AND (:minYear = 0 OR coalesce(EXTRACT(YEAR FROM p.ngay_sinh)::integer, p.nam_sinh)
                BETWEEN :minYear AND :maxYear)
            """;

    interface DirectoryPatient {
        Long getUserId();
        Long getPersonId();
        String getFullName();
        String getPhone();
        Integer getYearOfBirth();
        String getGender();
    }

    @Query(value = """
            SELECT a.ma_tai_khoan AS "userId", p.ma_nguoi AS "personId", p.ho_ten AS "fullName",
                   p.so_dien_thoai AS phone, p.gioi_tinh AS gender,
                   coalesce(EXTRACT(YEAR FROM p.ngay_sinh)::integer, p.nam_sinh) AS "yearOfBirth"
            """ + PATIENT_DIRECTORY_FILTER + " ORDER BY a.ma_tai_khoan",
            countQuery = "SELECT count(*) " + PATIENT_DIRECTORY_FILTER, nativeQuery = true)
    Page<DirectoryPatient> searchPatients(@Param("keyword") String keyword, @Param("gender") String gender,
                                          @Param("minYear") int minYear, @Param("maxYear") int maxYear,
                                          Pageable pageable);

    interface ActiveAccountRole {
        Long getRoleId();
        String getRoleName();
    }

    @Query("""
            select r.roleId as roleId, r.name as roleName from UserAccount u join u.role r
            where u.accountId = :id and u.active = true
            """)
    Optional<ActiveAccountRole> findActiveRole(Long id);

    @Query("select u.person.personId from UserAccount u where u.accountId = :id and u.active = true")
    Optional<Long> findActivePersonId(Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from UserAccount u where u.accountId = :id")
    Optional<UserAccount> findForAdminChange(Long id);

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

    boolean existsByPerson_PersonId(Long personId);

    @Override
    @EntityGraph(attributePaths = {"person"})
    Optional<UserAccount> findById(Long accountId);

    @Override
    @EntityGraph(attributePaths = {"person"})
    Page<UserAccount> findAll(Pageable pageable);

    @Query(value = "SELECT u FROM UserAccount u JOIN FETCH u.person p JOIN FETCH u.role r " +
                   "WHERE LOWER(u.username) LIKE LOWER(CONCAT('%', :search, '%')) " +
                   "OR LOWER(p.fullName) LIKE LOWER(CONCAT('%', :search, '%')) " +
                   "OR LOWER(p.phoneNumber) LIKE LOWER(CONCAT('%', :search, '%'))",
           countQuery = "SELECT count(u) FROM UserAccount u JOIN u.person p " +
                        "WHERE LOWER(u.username) LIKE LOWER(CONCAT('%', :search, '%')) " +
                        "OR LOWER(p.fullName) LIKE LOWER(CONCAT('%', :search, '%')) " +
                        "OR LOWER(p.phoneNumber) LIKE LOWER(CONCAT('%', :search, '%'))")
    Page<UserAccount> searchWithDetails(@Param("search") String search, Pageable pageable);
}

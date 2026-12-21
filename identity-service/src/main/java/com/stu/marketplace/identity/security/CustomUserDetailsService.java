package com.stu.marketplace.identity.security;

import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class CustomUserDetailsService implements UserDetailsService {

    private final JdbcTemplate jdbcTemplate;

    @Override
    public UserDetails loadUserByUsername(String emailOrStudentCode) throws UsernameNotFoundException {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT u.id, u.email, u.full_name, u.student_id, u.password_hash, u.role, u.status,
                       (SELECT v.status FROM user_verifications v WHERE v.user_id = u.id ORDER BY v.id DESC LIMIT 1) AS verification_status
                FROM users u
                WHERE LOWER(u.email) = LOWER(?) OR UPPER(u.student_id) = UPPER(?)
                LIMIT 1
                """,
                emailOrStudentCode, emailOrStudentCode
        );
        if (rows.isEmpty()) {
            throw new UsernameNotFoundException("Không tìm thấy tài khoản STU: " + emailOrStudentCode);
        }
        return mapPrincipal(rows.get(0));
    }

    public UserDetails loadUserById(Long id) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT u.id, u.email, u.full_name, u.student_id, u.password_hash, u.role, u.status,
                       (SELECT v.status FROM user_verifications v WHERE v.user_id = u.id ORDER BY v.id DESC LIMIT 1) AS verification_status
                FROM users u
                WHERE u.id = ?
                LIMIT 1
                """,
                id
        );
        if (rows.isEmpty()) {
            throw new UsernameNotFoundException("Không tìm thấy tài khoản với ID: " + id);
        }
        return mapPrincipal(rows.get(0));
    }

    private UserPrincipal mapPrincipal(Map<String, Object> r) {
        Long id = ((Number) r.get("id")).longValue();
        String email = (String) r.get("email");
        String fullName = (String) r.get("full_name");
        String studentCode = (String) r.get("student_id");
        String passwordHash = (String) r.get("password_hash");
        String role = r.get("role") != null ? r.get("role").toString() : "STUDENT";
        String status = r.get("status") != null ? r.get("status").toString() : "ACTIVE";
        String verif = r.get("verification_status") != null ? r.get("verification_status").toString() : null;
        return UserPrincipal.fromRow(id, email, fullName, studentCode, passwordHash, role, status, verif);
    }
}

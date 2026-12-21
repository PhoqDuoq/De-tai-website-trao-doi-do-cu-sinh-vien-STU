package com.stu.marketplace.identity.controller;

import com.stu.marketplace.common.client.InternalServiceClient;
import com.stu.marketplace.common.dto.ApiResponse;
import com.stu.marketplace.identity.security.JwtTokenProvider;
import com.stu.marketplace.identity.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.security.SecureRandom;
import java.sql.PreparedStatement;
import java.sql.Statement;
import java.util.*;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private static final Pattern STU_EMAIL_PATTERN = Pattern.compile("^[\\w.-]+@(student\\.stu\\.edu\\.vn|stu\\.edu\\.vn)$", Pattern.CASE_INSENSITIVE);
    private static final Pattern MSSV_PATTERN = Pattern.compile("^(DH[0-9]{8}|[A-Z0-9]{8,12})$", Pattern.CASE_INSENSITIVE);
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final JdbcTemplate jdbcTemplate;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider jwtTokenProvider;
    private final InternalServiceClient internalClient;

    @Value("${stu.services.interaction-url:http://localhost:8083}")
    private String interactionServiceUrl;

    @PostMapping("/register")
    public ResponseEntity<ApiResponse<Map<String, Object>>> register(@RequestBody Map<String, Object> body) {
        String email = str(body.get("email")).trim().toLowerCase();
        String password = str(body.get("password"));
        String fullName = str(body.get("fullName")).trim();
        String studentCodeRaw = str(body.get("studentCode")).trim();
        String phone = str(body.get("phone")).trim();

        if (email.isEmpty() || password.isEmpty() || fullName.isEmpty()) {
            return fail(400, "Vui lòng điền đầy đủ Họ tên, Email và Mật khẩu");
        }
        if (!STU_EMAIL_PATTERN.matcher(email).matches()) {
            return fail(400, "Email không hợp lệ! Bắt buộc phải sử dụng email sinh viên trường STU (@student.stu.edu.vn hoặc @stu.edu.vn). Hệ thống chặn mọi email cá nhân bên ngoài.");
        }

        String finalStudentCode = null;
        if (!studentCodeRaw.isEmpty()) {
            finalStudentCode = studentCodeRaw.toUpperCase();
            if (!MSSV_PATTERN.matcher(finalStudentCode).matches()) {
                return fail(400, "Mã số sinh viên không hợp lệ! MSSV trường STU gồm đúng 10 ký tự (Ví dụ: DH52201229 hoặc DH52001234).");
            }
        }

        List<Map<String, Object>> existing = jdbcTemplate.queryForList(
                "SELECT id, email, student_id FROM users WHERE LOWER(email) = ? OR (student_id = ? AND student_id IS NOT NULL)",
                email, finalStudentCode
        );
        if (!existing.isEmpty()) {
            if (email.equalsIgnoreCase(str(existing.get(0).get("email")))) {
                return fail(400, "Email sinh viên này đã được đăng ký tài khoản trên hệ thống STU");
            }
            return fail(400, "Mã số sinh viên này đã được đăng ký tài khoản trên hệ thống STU");
        }

        String passwordHash = passwordEncoder.encode(password);
        KeyHolder keyHolder = new GeneratedKeyHolder();
        final String codeInsert = finalStudentCode;
        final String phoneInsert = phone.isEmpty() ? null : phone;
        jdbcTemplate.update(con -> {
            PreparedStatement ps = con.prepareStatement(
                    "INSERT INTO users (student_id, email, password_hash, full_name, phone_number, role, status) VALUES (?, ?, ?, ?, ?, 'STUDENT', 'ACTIVE')",
                    Statement.RETURN_GENERATED_KEYS
            );
            ps.setString(1, codeInsert);
            ps.setString(2, email);
            ps.setString(3, passwordHash);
            ps.setString(4, fullName);
            ps.setString(5, phoneInsert);
            return ps;
        }, keyHolder);

        long newUserId = keyHolder.getKey().longValue();

        // Send welcome notification via interaction-service
        internalClient.post(interactionServiceUrl + "/internal/notifications", Map.of(
                "userId", newUserId,
                "title", "Chào mừng gia nhập STU Market!",
                "content", "Tài khoản sinh viên STU của bạn đã được khởi tạo thành công. Vui lòng tải ảnh thẻ sinh viên để kiểm duyệt viên xác minh tài khoản.",
                "type", "SYSTEM",
                "linkUrl", "/verify-student"
        ));

        UserPrincipal principal = UserPrincipal.fromRow(newUserId, email, fullName, finalStudentCode, passwordHash, "STUDENT", "ACTIVE", "UNVERIFIED");
        String accessToken = jwtTokenProvider.generateAccessToken(principal);
        String rawRefresh = createAndStoreRefreshToken(newUserId);

        Map<String, Object> userPayload = buildUserPayload(newUserId, email, fullName, finalStudentCode, "STUDENT", "ACTIVE", "UNVERIFIED");
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("accessToken", accessToken);
        data.put("refreshToken", rawRefresh);
        data.put("user", userPayload);

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.created("Đăng ký tài khoản sinh viên STU thành công!", data));
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<Map<String, Object>>> login(@RequestBody Map<String, Object> body) {
        String identifier = str(body.get("emailOrStudentCode")).trim();
        if (identifier.isEmpty()) identifier = str(body.get("email")).trim();
        String password = str(body.get("password"));

        if (identifier.isEmpty() || password.isEmpty()) {
            return fail(400, "Vui lòng nhập Email/MSSV và Mật khẩu");
        }

        List<Map<String, Object>> users = jdbcTemplate.queryForList(
                """
                SELECT u.id, u.student_id, u.email, u.password_hash, u.full_name, u.role, u.status,
                       (SELECT v.status FROM user_verifications v WHERE v.user_id = u.id ORDER BY v.id DESC LIMIT 1) AS verification_status
                FROM users u
                WHERE LOWER(u.email) = LOWER(?) OR UPPER(u.student_id) = UPPER(?)
                LIMIT 1
                """,
                identifier, identifier
        );
        if (users.isEmpty()) {
            return fail(401, "Tài khoản không tồn tại trong hệ thống STU");
        }

        Map<String, Object> u = users.get(0);
        String hash = str(u.get("password_hash"));
        if (!passwordEncoder.matches(password, hash)) {
            return fail(401, "Mật khẩu không chính xác");
        }

        String status = str(u.get("status")).toUpperCase();
        if ("LOCKED".equals(status) || "BANNED".equals(status) || "SUSPENDED".equals(status)) {
            return fail(403, "Tài khoản STU của bạn đã bị KHÓA do vi phạm quy chế sàn. Vui lòng liên hệ Quản trị viên hoặc Phòng Công tác Sinh viên STU.");
        }

        long userId = ((Number) u.get("id")).longValue();
        String role = str(u.get("role")).isEmpty() ? "STUDENT" : str(u.get("role")).toUpperCase();
        String verif = u.get("verification_status") != null ? u.get("verification_status").toString() : ("STUDENT".equals(role) ? "UNVERIFIED" : "VERIFIED");

        UserPrincipal principal = UserPrincipal.fromRow(
                userId, str(u.get("email")), str(u.get("full_name")),
                u.get("student_id") != null ? u.get("student_id").toString() : null,
                hash, role, status, verif
        );
        String accessToken = jwtTokenProvider.generateAccessToken(principal);
        String rawRefresh = createAndStoreRefreshToken(userId);

        Map<String, Object> userPayload = buildUserPayload(
                userId, principal.getEmail(), principal.getFullName(),
                principal.getStudentCode(), role, status, verif
        );
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("accessToken", accessToken);
        data.put("refreshToken", rawRefresh);
        data.put("user", userPayload);

        return ResponseEntity.ok(ApiResponse.success("Đăng nhập thành công!", data));
    }

    @PostMapping("/refresh")
    public ResponseEntity<ApiResponse<Map<String, Object>>> refresh(@RequestBody Map<String, Object> body) {
        String rawToken = str(body.get("refreshToken")).trim();
        if (rawToken.isEmpty()) {
            return fail(401, "Thiếu mã làm mới phiên đăng nhập");
        }
        String tokenHash = jwtTokenProvider.hashToken(rawToken);
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT rt.id AS token_id, u.id, u.student_id, u.email, u.password_hash, u.full_name, u.role, u.status,
                       (SELECT v.status FROM user_verifications v WHERE v.user_id = u.id ORDER BY v.id DESC LIMIT 1) AS verification_status
                FROM refresh_tokens rt
                JOIN users u ON u.id = rt.user_id
                WHERE rt.token_hash = ? AND rt.revoked = 0 AND rt.expires_at > NOW()
                LIMIT 1
                """,
                tokenHash
        );
        if (rows.isEmpty()) {
            return fail(401, "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại");
        }
        Map<String, Object> r = rows.get(0);
        String status = str(r.get("status")).toUpperCase();
        if ("LOCKED".equals(status) || "BANNED".equals(status) || "SUSPENDED".equals(status)) {
            return fail(403, "Tài khoản STU đã bị khóa");
        }

        jdbcTemplate.update("UPDATE refresh_tokens SET revoked = 1 WHERE id = ?", ((Number) r.get("token_id")).longValue());

        long userId = ((Number) r.get("id")).longValue();
        String role = str(r.get("role")).isEmpty() ? "STUDENT" : str(r.get("role")).toUpperCase();
        String verif = r.get("verification_status") != null ? r.get("verification_status").toString() : ("STUDENT".equals(role) ? "UNVERIFIED" : "VERIFIED");

        UserPrincipal principal = UserPrincipal.fromRow(
                userId, str(r.get("email")), str(r.get("full_name")),
                r.get("student_id") != null ? r.get("student_id").toString() : null,
                str(r.get("password_hash")), role, status, verif
        );
        String newAccess = jwtTokenProvider.generateAccessToken(principal);
        String newRefresh = createAndStoreRefreshToken(userId);

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("accessToken", newAccess);
        data.put("refreshToken", newRefresh);
        data.put("user", buildUserPayload(userId, principal.getEmail(), principal.getFullName(), principal.getStudentCode(), role, status, verif));
        return ResponseEntity.ok(ApiResponse.success("Làm mới phiên đăng nhập thành công", data));
    }

    @PostMapping("/logout")
    public ResponseEntity<ApiResponse<Object>> logout(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody(required = false) Map<String, Object> body) {
        if (principal != null && principal.getId() != null && principal.getId() > 0) {
            jdbcTemplate.update("UPDATE refresh_tokens SET revoked = 1 WHERE user_id = ? AND revoked = 0", principal.getId());
        }
        return ResponseEntity.ok(ApiResponse.success("Đăng xuất thành công", null));
    }

    @GetMapping("/profile")
    public ResponseEntity<ApiResponse<Map<String, Object>>> profile(@AuthenticationPrincipal UserPrincipal principal) {
        if (principal == null) return fail(401, "Chưa đăng nhập");
        return ResponseEntity.ok(ApiResponse.success(buildUserPayload(
                principal.getId(), principal.getEmail(), principal.getFullName(),
                principal.getStudentCode(), principal.getRole(),
                principal.getAccountStatus().name(), principal.getVerificationStatus()
        )));
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<ApiResponse<Map<String, Object>>> forgotPassword(@RequestBody Map<String, Object> body) {
        String email = str(body.get("email")).trim().toLowerCase();
        if (email.isEmpty()) {
            return fail(400, "Vui lòng nhập email sinh viên STU");
        }
        List<Map<String, Object>> users = jdbcTemplate.queryForList(
                "SELECT id, email, full_name, status FROM users WHERE LOWER(email) = ? LIMIT 1",
                email
        );
        String demoResetCode = null;
        if (!users.isEmpty() && !"LOCKED".equalsIgnoreCase(str(users.get(0).get("status")))) {
            long uid = ((Number) users.get(0).get("id")).longValue();
            byte[] rnd = new byte[3];
            SECURE_RANDOM.nextBytes(rnd);
            StringBuilder hex = new StringBuilder("STU-");
            for (byte b : rnd) hex.append(String.format("%02X", b));
            String code = hex.toString();

            jdbcTemplate.update("UPDATE password_reset_tokens SET used = 1 WHERE user_id = ? AND used = 0", uid);
            jdbcTemplate.update(
                    "INSERT INTO password_reset_tokens (user_id, token, expires_at, used) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 15 MINUTE), 0)",
                    uid, code
            );
            demoResetCode = code;
        }
        Map<String, Object> data = new HashMap<>();
        data.put("demoResetCode", demoResetCode);
        return ResponseEntity.ok(ApiResponse.success("Nếu email STU tồn tại trong hệ thống, mã xác nhận khôi phục mật khẩu đã được tạo.", data));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<ApiResponse<Object>> resetPassword(@RequestBody Map<String, Object> body) {
        String cleanEmail = str(body.get("email")).trim().toLowerCase();
        String cleanToken = str(body.get("token")).trim().toUpperCase();
        String newPassword = str(body.get("newPassword"));

        if (cleanEmail.isEmpty() || cleanToken.isEmpty() || newPassword.length() < 6) {
            return fail(400, "Vui lòng nhập đầy đủ email, mã khôi phục và mật khẩu mới (tối thiểu 6 ký tự)");
        }
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT t.id AS token_id, u.id AS user_id
                FROM password_reset_tokens t
                JOIN users u ON u.id = t.user_id
                WHERE LOWER(u.email) = ? AND t.token = ? AND t.used = 0 AND t.expires_at > NOW()
                ORDER BY t.id DESC LIMIT 1
                """,
                cleanEmail, cleanToken
        );
        if (rows.isEmpty()) {
            return fail(400, "Mã khôi phục không chính xác hoặc đã hết hạn");
        }
        long userId = ((Number) rows.get(0).get("user_id")).longValue();
        long tokenId = ((Number) rows.get(0).get("token_id")).longValue();
        jdbcTemplate.update("UPDATE users SET password_hash = ? WHERE id = ?", passwordEncoder.encode(newPassword), userId);
        jdbcTemplate.update("UPDATE password_reset_tokens SET used = 1 WHERE id = ?", tokenId);

        return ResponseEntity.ok(ApiResponse.success("Đặt lại mật khẩu thành công! Bạn có thể đăng nhập bằng mật khẩu mới.", null));
    }

    private String createAndStoreRefreshToken(long userId) {
        String raw = jwtTokenProvider.generateRawRefreshToken();
        String hash = jwtTokenProvider.hashToken(raw);
        try {
            jdbcTemplate.update(
                    "INSERT INTO refresh_tokens (user_id, token_hash, expires_at, revoked) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 30 DAY), 0)",
                    userId, hash
            );
        } catch (Exception ignored) {}
        return raw;
    }

    private Map<String, Object> buildUserPayload(long id, String email, String fullName, String studentCode,
                                                 String role, String status, String verificationStatus) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", id);
        m.put("email", email);
        m.put("fullName", fullName);
        m.put("studentCode", studentCode);
        m.put("role", role);
        m.put("roles", List.of(role));
        m.put("status", status);
        m.put("verificationStatus", verificationStatus);
        return m;
    }

    private static String str(Object o) {
        return o == null ? "" : o.toString();
    }

    private static <T> ResponseEntity<ApiResponse<T>> fail(int status, String message) {
        return ResponseEntity.status(status).body(ApiResponse.<T>builder().success(false).code(status).message(message).build());
    }
}

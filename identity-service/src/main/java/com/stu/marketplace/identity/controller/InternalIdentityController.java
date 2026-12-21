package com.stu.marketplace.identity.controller;

import com.stu.marketplace.common.dto.ApiResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/internal")
@RequiredArgsConstructor
public class InternalIdentityController {

    private final JdbcTemplate jdbcTemplate;

    @GetMapping("/users/{id}")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getUserById(@PathVariable Long id) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT u.id, u.student_id AS studentCode, u.email, u.full_name AS fullName,
                       u.phone_number AS phone, u.avatar_url AS avatarUrl, u.faculty, u.student_class AS studentClass,
                       u.role, u.status,
                       (SELECT v.status FROM user_verifications v WHERE v.user_id = u.id ORDER BY v.id DESC LIMIT 1) AS verificationStatus
                FROM users u WHERE u.id = ? LIMIT 1
                """,
                id
        );
        if (rows.isEmpty()) {
            return ResponseEntity.ok(ApiResponse.success(Collections.emptyMap()));
        }
        Map<String, Object> u = new LinkedHashMap<>(rows.get(0));
        String role = u.get("role") != null ? u.get("role").toString() : "STUDENT";
        String verif = u.get("verificationStatus") != null ? u.get("verificationStatus").toString() : ("STUDENT".equals(role) ? "UNVERIFIED" : "VERIFIED");
        u.put("verificationStatus", verif);
        boolean isVerified = "ADMIN".equals(role) || "MODERATOR".equals(role) || "APPROVED".equalsIgnoreCase(verif) || "VERIFIED".equalsIgnoreCase(verif);
        u.put("isVerified", isVerified);
        return ResponseEntity.ok(ApiResponse.success(u));
    }

    @GetMapping("/users/batch")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getUsersBatch(@RequestParam(required = false) String ids) {
        if (ids == null || ids.isBlank()) {
            return ResponseEntity.ok(ApiResponse.success(Collections.emptyMap()));
        }
        List<Long> idList = Arrays.stream(ids.split(","))
                .map(String::trim)
                .filter(s -> s.matches("\\d+"))
                .map(Long::parseLong)
                .distinct()
                .toList();
        if (idList.isEmpty()) {
            return ResponseEntity.ok(ApiResponse.success(Collections.emptyMap()));
        }
        String placeholders = String.join(",", Collections.nCopies(idList.size(), "?"));
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT u.id, u.student_id AS studentCode, u.email, u.full_name AS fullName, u.phone_number AS phone, " +
                "u.avatar_url AS avatarUrl, u.faculty, u.role, u.status, " +
                "(SELECT v.status FROM user_verifications v WHERE v.user_id = u.id ORDER BY v.id DESC LIMIT 1) AS verificationStatus " +
                "FROM users u WHERE u.id IN (" + placeholders + ")",
                idList.toArray()
        );
        Map<String, Object> byId = new LinkedHashMap<>();
        for (Map<String, Object> r : rows) {
            byId.put(String.valueOf(r.get("id")), r);
        }
        return ResponseEntity.ok(ApiResponse.success(byId));
    }

    @GetMapping("/users/staff-ids")
    public ResponseEntity<ApiResponse<List<Long>>> getStaffIds() {
        List<Long> ids = jdbcTemplate.queryForList(
                "SELECT id FROM users WHERE role IN ('MODERATOR','ADMIN') AND status = 'ACTIVE'", Long.class);
        return ResponseEntity.ok(ApiResponse.success(ids));
    }

    @GetMapping("/users/search")
    public ResponseEntity<ApiResponse<List<Long>>> searchUserIdsByName(@RequestParam(required = false) String q) {
        if (q == null || q.isBlank()) {
            return ResponseEntity.ok(ApiResponse.success(Collections.emptyList()));
        }
        String like = "%" + q.trim() + "%";
        List<Long> ids = jdbcTemplate.queryForList(
                "SELECT id FROM users WHERE full_name LIKE ? OR student_id LIKE ?", Long.class, like, like);
        return ResponseEntity.ok(ApiResponse.success(ids));
    }

    @GetMapping("/users/stats")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getVerificationStats() {
        Map<String, Object> v = jdbcTemplate.queryForMap(
                """
                SELECT COALESCE(SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END), 0) AS pendingVerifications,
                       COALESCE(SUM(CASE WHEN status IN ('APPROVED','VERIFIED') THEN 1 ELSE 0 END), 0) AS approvedVerifications
                FROM user_verifications
                """
        );
        return ResponseEntity.ok(ApiResponse.success(v));
    }

    @PatchMapping("/users/{id}/lock")
    public ResponseEntity<ApiResponse<Map<String, Object>>> lockUser(@PathVariable Long id, @RequestBody(required = false) Map<String, Object> body) {
        String status = (body != null && body.get("status") != null) ? body.get("status").toString() : "LOCKED";
        jdbcTemplate.update("UPDATE users SET status = ? WHERE id = ?", status, id);
        return ResponseEntity.ok(ApiResponse.success(Map.of("id", id, "status", status)));
    }

    @PostMapping("/audit-logs")
    public ResponseEntity<ApiResponse<Map<String, Object>>> createAuditLog(@RequestBody Map<String, Object> body) {
        long actorId = body.get("actorId") instanceof Number n ? n.longValue() : 0L;
        String actorName = body.get("actorName") != null ? body.get("actorName").toString() : "System";
        String actorRole = body.get("actorRole") != null ? body.get("actorRole").toString() : "SYSTEM";
        String action = body.get("action") != null ? body.get("action").toString() : "SYSTEM_EVENT";
        String targetType = body.get("targetType") != null ? body.get("targetType").toString() : "SYSTEM";
        String targetId = body.get("targetId") != null ? body.get("targetId").toString() : null;
        String details = body.get("details") != null ? body.get("details").toString() : "";
        String ip = body.get("ipAddress") != null ? body.get("ipAddress").toString() : "127.0.0.1";

        jdbcTemplate.update(
                "INSERT INTO audit_logs (actor_id, actor_name, actor_role, action, target_type, target_id, details, ip_address) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                actorId, actorName, actorRole, action, targetType, targetId, details, ip
        );
        return ResponseEntity.ok(ApiResponse.success(Map.of("recorded", true)));
    }
}

package com.stu.marketplace.identity.controller;

import com.stu.marketplace.common.client.InternalServiceClient;
import com.stu.marketplace.common.dto.ApiResponse;
import com.stu.marketplace.identity.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.util.*;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/v1/students")
@RequiredArgsConstructor
public class StudentVerificationController {

    private static final Pattern MSSV_PATTERN = Pattern.compile("^(DH[0-9]{8}|[A-Z0-9]{8,12})$", Pattern.CASE_INSENSITIVE);
    private static final Pattern STU_EMAIL_PATTERN = Pattern.compile("@(student\\.)?stu\\.edu\\.vn$", Pattern.CASE_INSENSITIVE);

    private final JdbcTemplate jdbcTemplate;
    private final InternalServiceClient internalClient;

    @Value("${stu.services.interaction-url:http://localhost:8083}")
    private String interactionServiceUrl;

    @Value("${stu.services.moderation-url:http://localhost:8085}")
    private String moderationServiceUrl;

    @PostMapping("/verify")
    public ResponseEntity<ApiResponse<Map<String, Object>>> submitVerification(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody Map<String, Object> body) {
        if (principal == null) return fail(401, "Chưa đăng nhập");

        String studentCode = body.get("studentCode") != null ? body.get("studentCode").toString().trim() : "";
        String cardImage = body.get("evidenceReference") != null ? body.get("evidenceReference").toString().trim() : "";
        String method = body.get("method") != null ? body.get("method").toString().trim() : "MANUAL_REVIEW";

        if (cardImage.length() < 5) {
            return fail(400, "Vui lòng tải lên ảnh thẻ sinh viên STU hoặc cung cấp đường dẫn minh chứng hợp lệ!");
        }

        List<Map<String, Object>> existing = jdbcTemplate.queryForList(
                "SELECT id, status, student_card_image_url FROM user_verifications WHERE user_id = ? ORDER BY id DESC LIMIT 1",
                principal.getId()
        );
        if (!existing.isEmpty()) {
            String latestStatus = String.valueOf(existing.get(0).get("status"));
            Object latestImg = existing.get(0).get("student_card_image_url");
            if ("APPROVED".equalsIgnoreCase(latestStatus) || "VERIFIED".equalsIgnoreCase(latestStatus)) {
                return fail(409, "Tài khoản của bạn đã được xác thực sinh viên STU trước đó!");
            }
            if ("PENDING".equalsIgnoreCase(latestStatus) && latestImg != null && !latestImg.toString().isBlank()) {
                return fail(409, "Bạn đã có hồ sơ xác minh thẻ sinh viên đang chờ kiểm duyệt viên xét duyệt!");
            }
        }

        if (!studentCode.isEmpty()) {
            String code = studentCode.toUpperCase();
            if (!MSSV_PATTERN.matcher(code).matches()) {
                return fail(400, "Mã số sinh viên không hợp lệ! MSSV trường STU gồm 10 ký tự (Ví dụ: DH52201229)");
            }
            List<Map<String, Object>> dup = jdbcTemplate.queryForList(
                    "SELECT id FROM users WHERE student_id = ? AND id <> ? LIMIT 1", code, principal.getId());
            if (!dup.isEmpty()) {
                return fail(409, "Mã số sinh viên này đã được liên kết với một tài khoản khác trên hệ thống STU!");
            }
            jdbcTemplate.update("UPDATE users SET student_id = ? WHERE id = ?", code, principal.getId());
        }

        boolean isSso = "INSTITUTION_API".equalsIgnoreCase(method) && STU_EMAIL_PATTERN.matcher(principal.getEmail() != null ? principal.getEmail() : "").find();
        String initialStatus = isSso ? "APPROVED" : "PENDING";

        long verifId;
        if (!existing.isEmpty() && "PENDING".equalsIgnoreCase(String.valueOf(existing.get(0).get("status")))
                && (existing.get(0).get("student_card_image_url") == null || existing.get(0).get("student_card_image_url").toString().isBlank())) {
            verifId = ((Number) existing.get(0).get("id")).longValue();
            jdbcTemplate.update(
                    "UPDATE user_verifications SET student_card_image_url = ?, status = ?, rejection_reason = NULL WHERE id = ?",
                    cardImage, initialStatus, verifId
            );
        } else {
            KeyHolder kh = new GeneratedKeyHolder();
            jdbcTemplate.update(con -> {
                PreparedStatement ps = con.prepareStatement(
                        "INSERT INTO user_verifications (user_id, student_card_image_url, status) VALUES (?, ?, ?)",
                        Statement.RETURN_GENERATED_KEYS
                );
                ps.setLong(1, principal.getId());
                ps.setString(2, cardImage);
                ps.setString(3, initialStatus);
                return ps;
            }, kh);
            verifId = kh.getKey().longValue();
        }

        if ("PENDING".equals(initialStatus)) {
            List<Long> staffIds = jdbcTemplate.queryForList(
                    "SELECT id FROM users WHERE role IN ('MODERATOR', 'ADMIN') AND status = 'ACTIVE'", Long.class);
            String displayCode = !studentCode.isEmpty() ? studentCode.toUpperCase() : (principal.getStudentCode() != null ? principal.getStudentCode() : "STU");
            for (Long sid : staffIds) {
                internalClient.post(interactionServiceUrl + "/internal/notifications", Map.of(
                        "userId", sid,
                        "title", "Hồ sơ xác minh thẻ SV mới cần duyệt",
                        "content", "Sinh viên " + principal.getFullName() + " (" + displayCode + ") vừa nộp ảnh thẻ SV chờ Kiểm duyệt viên đối chiếu.",
                        "type", "VERIFICATION",
                        "linkUrl", "/moderator/verifications"
                ));
            }
        }

        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(
                "APPROVED".equals(initialStatus)
                        ? "Xác minh thẻ sinh viên STU qua SSO thành công!"
                        : "Đã gửi hồ sơ xác minh thẻ sinh viên! Kiểm duyệt viên STU sẽ xét duyệt sớm.",
                Map.of("id", verifId, "status", initialStatus)
        ));
    }

    @GetMapping("/my-verifications")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getMyVerifications(@AuthenticationPrincipal UserPrincipal principal) {
        if (principal == null) return fail(401, "Chưa đăng nhập");
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT v.id, v.user_id AS userId, u.student_id AS studentCode,
                       v.student_card_image_url AS evidenceReference,
                       v.status, v.rejection_reason AS rejectionReason,
                       v.verified_at AS verifiedAt, v.created_at AS createdAt,
                       'MANUAL_REVIEW' AS method
                FROM user_verifications v
                JOIN users u ON u.id = v.user_id
                WHERE v.user_id = ?
                ORDER BY v.id DESC
                """,
                principal.getId()
        );
        return ResponseEntity.ok(ApiResponse.success(rows));
    }

    @GetMapping("/verifications")
    @PreAuthorize("hasAnyRole('MODERATOR','ADMIN')")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getAllVerifications() {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT v.id, v.user_id AS userId, v.student_card_image_url AS evidenceReference,
                       v.status, v.rejection_reason AS rejectionReason, v.verified_at AS verifiedAt,
                       v.created_at AS createdAt,
                       u.full_name AS fullName, u.student_id AS studentCode, u.email, u.faculty,
                       'MANUAL_REVIEW' AS method
                FROM user_verifications v
                JOIN users u ON v.user_id = u.id
                ORDER BY CASE WHEN v.status = 'PENDING' THEN 0 ELSE 1 END ASC, v.id DESC
                """
        );
        return ResponseEntity.ok(ApiResponse.success(rows));
    }

    @PatchMapping("/verifications/{id}/review")
    @PreAuthorize("hasAnyRole('MODERATOR','ADMIN')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> reviewVerification(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        String rawStatus = body.get("status") != null ? body.get("status").toString().trim().toUpperCase() : "";
        String note = body.get("note") != null ? body.get("note").toString().trim() : "";

        List<Map<String, Object>> vRows = jdbcTemplate.queryForList(
                """
                SELECT v.*, u.full_name, u.student_id
                FROM user_verifications v
                JOIN users u ON v.user_id = u.id
                WHERE v.id = ?
                """,
                id
        );
        if (vRows.isEmpty()) return fail(404, "Không tìm thấy hồ sơ xác minh");

        Map<String, Object> v = vRows.get(0);
        long targetUserId = ((Number) v.get("user_id")).longValue();
        String fullName = String.valueOf(v.get("full_name"));
        String studentId = v.get("student_id") != null ? v.get("student_id").toString() : "";

        String normalizedStatus = "VERIFIED".equals(rawStatus) ? "APPROVED" : rawStatus;
        String rejReason = "REJECTED".equals(normalizedStatus)
                ? (note.isEmpty() ? "Ảnh thẻ sinh viên chưa rõ nét" : note)
                : null;

        jdbcTemplate.update(
                "UPDATE user_verifications SET status = ?, rejection_reason = ?, verified_by = ?, verified_at = NOW() WHERE id = ?",
                normalizedStatus, rejReason, principal.getId(), id
        );

        internalClient.post(interactionServiceUrl + "/internal/notifications", Map.of(
                "userId", targetUserId,
                "title", "APPROVED".equals(normalizedStatus) ? "Xác thực thẻ sinh viên STU thành công" : "Hồ sơ xác minh thẻ sinh viên bị từ chối",
                "content", "APPROVED".equals(normalizedStatus)
                        ? "Hồ sơ xác minh MSSV " + studentId + " của bạn đã được phê duyệt. Bạn đã có huy hiệu \"SV STU Đã xác minh\"."
                        : "Hồ sơ xác minh bị từ chối." + (!note.isEmpty() ? " Lý do: " + note : " Vui lòng chụp rõ mặt trước thẻ sinh viên STU và gửi lại."),
                "type", "VERIFICATION",
                "linkUrl", "/profile"
        ));

        String actionName = "APPROVED".equals(normalizedStatus) ? "VERIFY_STUDENT" : "REJECT_VERIFICATION";
        internalClient.post(moderationServiceUrl + "/internal/moderation-logs", Map.of(
                "moderatorId", principal.getId(),
                "actionType", actionName,
                "targetType", "USER",
                "targetId", targetUserId,
                "reason", !note.isEmpty() ? note : ("Duyệt hồ sơ thẻ sinh viên " + fullName + " (" + studentId + ") -> " + normalizedStatus)
        ));

        jdbcTemplate.update(
                "INSERT INTO audit_logs (actor_id, actor_name, actor_role, action, target_type, target_id, details, ip_address) VALUES (?, ?, ?, ?, 'USER_VERIFICATION', ?, ?, '127.0.0.1')",
                principal.getId(), principal.getFullName(), principal.getRole(), actionName, String.valueOf(id),
                principal.getFullName() + " cập nhật hồ sơ xác minh SV " + fullName + " (" + studentId + ") thành " + normalizedStatus + (!note.isEmpty() ? ": " + note : "")
        );

        Map<String, Object> resData = new LinkedHashMap<>();
        resData.put("id", id);
        resData.put("status", normalizedStatus);
        resData.put("note", note);
        return ResponseEntity.ok(ApiResponse.success("Đã xử lý hồ sơ xác minh thành công!", resData));
    }

    private static <T> ResponseEntity<ApiResponse<T>> fail(int status, String message) {
        return ResponseEntity.status(status).body(ApiResponse.<T>builder().success(false).code(status).message(message).build());
    }
}

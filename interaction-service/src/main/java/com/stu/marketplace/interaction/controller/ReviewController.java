package com.stu.marketplace.interaction.controller;

import com.stu.marketplace.common.client.InternalServiceClient;
import com.stu.marketplace.common.dto.ApiResponse;
import com.stu.marketplace.interaction.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.util.*;

@RestController
@RequiredArgsConstructor
public class ReviewController {

    private final JdbcTemplate jdbcTemplate;
    private final InternalServiceClient internalClient;

    @Value("${stu.services.identity-url:http://localhost:8081}")
    private String identityServiceUrl;

    @Value("${stu.services.transaction-url:http://localhost:8084}")
    private String transactionServiceUrl;

    @Value("${stu.services.moderation-url:http://localhost:8085}")
    private String moderationServiceUrl;

    @GetMapping({"/api/v1/users/{id}/reviews", "/api/v1/reviews/user/{id}"})
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getUserReviews(@PathVariable Long id) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT id, reviewer_id AS reviewerId, reviewee_id AS revieweeId,
                       transaction_id AS transactionId, rating, comment, created_at AS createdAt
                FROM reviews
                WHERE reviewee_id = ?
                ORDER BY id DESC
                """,
                id
        );
        enrichReviewers(rows);
        return ResponseEntity.ok(ApiResponse.success(rows));
    }

    @GetMapping("/api/v1/reviews/transaction/{transactionId}")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getReviewsByTransaction(@PathVariable Long transactionId) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT id, reviewer_id AS reviewerId, reviewee_id AS revieweeId,
                       transaction_id AS transactionId, rating, comment, created_at AS createdAt
                FROM reviews
                WHERE transaction_id = ?
                ORDER BY id DESC
                """,
                transactionId
        );
        enrichReviewers(rows);
        return ResponseEntity.ok(ApiResponse.success(rows));
    }

    @PostMapping("/api/v1/transactions/{id}/reviews")
    public ResponseEntity<ApiResponse<Map<String, Object>>> submitTransactionReview(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        if (principal == null) return fail(401, "Chưa đăng nhập");
        ResponseEntity<ApiResponse<Map<String, Object>>> guard = checkVerifiedAndActive(principal);
        if (guard != null) return guard;

        if (id == null || id <= 0) return fail(400, "Mã giao dịch không hợp lệ");

        Integer numRating = parseExactInt(body.get("rating"));
        if (numRating == null || numRating < 1 || numRating > 5) {
            return fail(400, "Số sao đánh giá không hợp lệ! Vui lòng chọn số nguyên từ 1 đến 5 sao.");
        }

        String cleanComment = body.get("comment") != null ? body.get("comment").toString().trim() : "";
        if (cleanComment.length() < 5 || cleanComment.length() > 1000) {
            return fail(400, "Vui lòng nhập nhận xét chi tiết về đối tác và sản phẩm (tối thiểu 5 ký tự, tối đa 1000 ký tự).");
        }

        Map<String, Object> kwCheck = internalClient.post(moderationServiceUrl + "/internal/keywords/check",
                Map.of("text", cleanComment));
        if (kwCheck.get("matchedAutoReject") instanceof Map<?, ?> rej && !rej.isEmpty()) {
            return fail(400, "Nội dung đánh giá vi phạm quy chế STU: chứa từ khóa bị cấm \"" + rej.get("keyword") + "\". Vui lòng chỉnh sửa trước khi gửi.");
        }

        Map<String, Object> tx = internalClient.getMap(transactionServiceUrl + "/internal/transactions/" + id);
        if (tx.isEmpty() || tx.get("id") == null) {
            return fail(404, "Không tìm thấy giao dịch cần đánh giá");
        }
        Long buyerId = InternalServiceClient.toLong(tx.get("buyerId"));
        Long sellerId = InternalServiceClient.toLong(tx.get("sellerId"));
        String txStatus = InternalServiceClient.toStr(tx.get("status"));

        if (!Objects.equals(principal.getId(), buyerId) && !Objects.equals(principal.getId(), sellerId)) {
            return fail(403, "Bạn không phải thành viên của giao dịch này");
        }
        if (!"COMPLETED".equalsIgnoreCase(txStatus)) {
            return fail(400, "Chỉ có thể gửi đánh giá sau khi giao dịch đã hoàn tất (COMPLETED)");
        }

        long revieweeId = Objects.equals(principal.getId(), buyerId) ? sellerId : buyerId;
        if (revieweeId == principal.getId()) {
            return fail(400, "Bạn không thể tự đánh giá chính mình!");
        }

        List<Map<String, Object>> dup = jdbcTemplate.queryForList(
                "SELECT id FROM reviews WHERE transaction_id = ? AND reviewer_id = ? LIMIT 1",
                id, principal.getId()
        );
        if (!dup.isEmpty()) {
            return fail(409, "Bạn đã gửi đánh giá cho giao dịch này trước đó rồi, không thể đánh giá trùng lặp!");
        }

        long insertId;
        try {
            KeyHolder kh = new GeneratedKeyHolder();
            jdbcTemplate.update(con -> {
                PreparedStatement ps = con.prepareStatement(
                        "INSERT INTO reviews (reviewer_id, reviewee_id, transaction_id, rating, comment) VALUES (?, ?, ?, ?, ?)",
                        Statement.RETURN_GENERATED_KEYS
                );
                ps.setLong(1, principal.getId());
                ps.setLong(2, revieweeId);
                ps.setLong(3, id);
                ps.setInt(4, numRating);
                ps.setString(5, cleanComment);
                return ps;
            }, kh);
            insertId = kh.getKey().longValue();
        } catch (DuplicateKeyException ex) {
            return fail(409, "Bạn đã gửi đánh giá cho giao dịch này trước đó rồi, không thể đánh giá trùng lặp!");
        }

        try {
            jdbcTemplate.update(
                    "INSERT INTO notifications (user_id, title, content, type, link_url) VALUES (?, 'Bạn nhận được đánh giá mới từ bạn học STU', ?, 'SYSTEM', '/profile')",
                    revieweeId, principal.getFullName() + " đã đánh giá " + numRating + "★ cho giao dịch vừa hoàn tất."
            );
        } catch (Exception ignored) {}

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("id", insertId);
        data.put("transactionId", id);
        data.put("revieweeId", revieweeId);
        data.put("rating", numRating);
        data.put("comment", cleanComment);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.created("Cảm ơn bạn đã gửi đánh giá đối tác sinh viên STU!", data));
    }

    private void enrichReviewers(List<Map<String, Object>> rows) {
        if (rows.isEmpty()) return;
        Set<Long> ids = new LinkedHashSet<>();
        for (Map<String, Object> r : rows) {
            Long rid = InternalServiceClient.toLong(r.get("reviewerId"));
            if (rid != null) ids.add(rid);
        }
        if (ids.isEmpty()) return;
        Map<String, Object> usersById = internalClient.getMap(
                identityServiceUrl + "/internal/users/batch?ids=" + InternalServiceClient.joinIds(ids));
        for (Map<String, Object> r : rows) {
            Object uObj = usersById.get(String.valueOf(r.get("reviewerId")));
            if (uObj instanceof Map<?, ?> u) {
                r.put("reviewerName", u.get("fullName"));
                r.put("reviewerStudentCode", u.get("studentCode"));
            }
        }
    }

    private ResponseEntity<ApiResponse<Map<String, Object>>> checkVerifiedAndActive(UserPrincipal principal) {
        Map<String, Object> user = internalClient.getMap(identityServiceUrl + "/internal/users/" + principal.getId());
        if (user.isEmpty()) return null;
        String st = InternalServiceClient.toStr(user.get("status"));
        if (st != null && !"ACTIVE".equalsIgnoreCase(st)) {
            return fail(403, "Tài khoản của bạn đã bị khóa bởi Quản trị viên STU. Vui lòng liên hệ Ban quản trị!");
        }
        if (principal.isStaff()) return null;
        Object v = user.get("isVerified");
        boolean verified = (v instanceof Boolean b && b) || (v instanceof Number n && n.intValue() != 0) || "true".equalsIgnoreCase(String.valueOf(v));
        if (!verified) {
            return fail(403, "Tài khoản sinh viên chưa được xác minh thẻ SV STU! Vui lòng vào mục \"Xác minh SV\" để gửi thẻ sinh viên chờ Ban Kiểm Duyệt phê duyệt trước khi đăng tin hoặc giao dịch.");
        }
        return null;
    }

    private static Integer parseExactInt(Object o) {
        if (o == null) return null;
        if (o instanceof Integer i) return i;
        if (o instanceof Long l) return l.intValue();
        String s = o.toString().trim();
        if (s.isEmpty()) return null;
        try {
            double d = Double.parseDouble(s);
            if (Double.isNaN(d) || Double.isInfinite(d) || d != Math.floor(d)) return null;
            return (int) d;
        } catch (Exception e) {
            return null;
        }
    }

    private static <T> ResponseEntity<ApiResponse<T>> fail(int status, String message) {
        return ResponseEntity.status(status).body(ApiResponse.<T>builder().success(false).code(status).message(message).build());
    }
}

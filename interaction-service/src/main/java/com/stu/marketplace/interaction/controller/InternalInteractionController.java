package com.stu.marketplace.interaction.controller;

import com.stu.marketplace.common.client.InternalServiceClient;
import com.stu.marketplace.common.dto.ApiResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;

@RestController
@RequestMapping("/internal")
@RequiredArgsConstructor
public class InternalInteractionController {

    private final JdbcTemplate jdbcTemplate;
    private final InternalServiceClient internalClient;

    @Value("${stu.services.identity-url:http://localhost:8081}")
    private String identityServiceUrl;

    @PostMapping("/notifications")
    public ResponseEntity<ApiResponse<Map<String, Object>>> createNotification(@RequestBody Map<String, Object> body) {
        Long userId = InternalServiceClient.toLong(body.get("userId"));
        if (userId == null || userId <= 0) {
            return ResponseEntity.ok(ApiResponse.success(Map.of("created", false)));
        }
        String title = body.get("title") != null ? body.get("title").toString() : "Thông báo STU";
        String content = body.get("content") != null ? body.get("content").toString() : "";
        String type = body.get("type") != null ? body.get("type").toString() : "SYSTEM";
        Long referenceId = InternalServiceClient.toLong(body.get("referenceId"));
        String linkUrl = body.get("linkUrl") != null ? body.get("linkUrl").toString() : null;

        jdbcTemplate.update(
                "INSERT INTO notifications (user_id, title, content, type, reference_id, link_url) VALUES (?, ?, ?, ?, ?, ?)",
                userId, title, content, type, referenceId, linkUrl
        );
        return ResponseEntity.ok(ApiResponse.success(Map.of("created", true)));
    }

    @GetMapping("/reviews/user/{userId}/stats")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getUserReviewStats(@PathVariable Long userId) {
        Map<String, Object> row = jdbcTemplate.queryForMap(
                "SELECT COUNT(*) AS reviewCount, COALESCE(AVG(rating), 0) AS avgRating FROM reviews WHERE reviewee_id = ?",
                userId
        );
        long cnt = ((Number) row.get("reviewCount")).longValue();
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("reviewCount", cnt);
        if (cnt > 0 && row.get("avgRating") instanceof Number n) {
            data.put("avgRating", BigDecimal.valueOf(n.doubleValue()).setScale(1, RoundingMode.HALF_UP).doubleValue());
        } else {
            data.put("avgRating", null);
        }
        return ResponseEntity.ok(ApiResponse.success(data));
    }

    @GetMapping("/reviews/user/{userId}")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getUserReviewsInternal(@PathVariable Long userId) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT id, reviewer_id AS reviewerId, reviewee_id AS revieweeId,
                       transaction_id AS transactionId, rating, comment, created_at AS createdAt
                FROM reviews
                WHERE reviewee_id = ?
                ORDER BY id DESC
                """,
                userId
        );
        if (!rows.isEmpty()) {
            Set<Long> ids = new LinkedHashSet<>();
            for (Map<String, Object> r : rows) {
                Long rid = InternalServiceClient.toLong(r.get("reviewerId"));
                if (rid != null) ids.add(rid);
            }
            if (!ids.isEmpty()) {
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
        }
        return ResponseEntity.ok(ApiResponse.success(rows));
    }

    @GetMapping("/reviews/reviewed-tx-ids")
    public ResponseEntity<ApiResponse<List<Long>>> getReviewedTxIds(@RequestParam Long reviewerId) {
        List<Long> txIds = jdbcTemplate.queryForList(
                "SELECT transaction_id FROM reviews WHERE reviewer_id = ?", Long.class, reviewerId);
        return ResponseEntity.ok(ApiResponse.success(txIds));
    }
}

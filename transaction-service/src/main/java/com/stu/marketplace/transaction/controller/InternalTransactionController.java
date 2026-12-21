package com.stu.marketplace.transaction.controller;

import com.stu.marketplace.common.dto.ApiResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/internal/transactions")
@RequiredArgsConstructor
public class InternalTransactionController {

    private final JdbcTemplate jdbcTemplate;

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getTransactionById(@PathVariable Long id) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT id, transaction_code AS transactionCode, listing_id AS listingId,
                       buyer_id AS buyerId, seller_id AS sellerId, agreed_price AS agreedPrice,
                       transaction_type AS transactionType, meeting_location AS meetingLocation,
                       meeting_time AS meetingTime, status
                FROM transactions WHERE id = ? LIMIT 1
                """,
                id
        );
        if (rows.isEmpty()) return ResponseEntity.ok(ApiResponse.success(Collections.emptyMap()));
        return ResponseEntity.ok(ApiResponse.success(rows.get(0)));
    }

    @GetMapping("/listing/{listingId}/has-open")
    public ResponseEntity<ApiResponse<Map<String, Object>>> hasOpenTransactions(
            @PathVariable Long listingId,
            @RequestParam(defaultValue = "false") boolean includeRequested) {
        String sql = includeRequested
                ? "SELECT COUNT(*) FROM transactions WHERE listing_id = ? AND status IN ('REQUESTED', 'ACCEPTED', 'CONFIRMED', 'DISPUTED')"
                : "SELECT COUNT(*) FROM transactions WHERE listing_id = ? AND status IN ('ACCEPTED', 'CONFIRMED', 'DISPUTED')";
        Long cnt = jdbcTemplate.queryForObject(sql, Long.class, listingId);
        return ResponseEntity.ok(ApiResponse.success(Map.of("hasOpen", cnt != null && cnt > 0, "count", cnt != null ? cnt : 0L)));
    }

    @GetMapping("/open-listing-ids")
    public ResponseEntity<ApiResponse<List<Long>>> getOpenListingIds() {
        List<Long> ids = jdbcTemplate.queryForList(
                "SELECT DISTINCT listing_id FROM transactions WHERE status IN ('ACCEPTED', 'CONFIRMED')",
                Long.class
        );
        return ResponseEntity.ok(ApiResponse.success(ids));
    }

    @GetMapping("/user/{userId}/stats")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getUserTxStats(@PathVariable Long userId) {
        Map<String, Object> row = jdbcTemplate.queryForMap(
                """
                SELECT COUNT(*) AS completedTransactions,
                       COALESCE(SUM(agreed_price), 0) AS completedValue
                FROM transactions
                WHERE (buyer_id = ? OR seller_id = ?) AND status = 'COMPLETED'
                """,
                userId, userId
        );
        return ResponseEntity.ok(ApiResponse.success(row));
    }

    @GetMapping("/stats")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getGlobalStats() {
        Map<String, Object> row = jdbcTemplate.queryForMap(
                """
                SELECT COUNT(*) AS totalTransactions,
                       COALESCE(SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END), 0) AS completedTransactions,
                       COALESCE(SUM(CASE WHEN status IN ('REQUESTED', 'ACCEPTED', 'CONFIRMED') THEN 1 ELSE 0 END), 0) AS pendingTransactions,
                       COALESCE(SUM(CASE WHEN status IN ('REQUESTED', 'ACCEPTED', 'CONFIRMED') THEN 1 ELSE 0 END), 0) AS activeTransactions,
                       COALESCE(SUM(CASE WHEN status = 'DISPUTED' THEN 1 ELSE 0 END), 0) AS disputedTransactions,
                       COALESCE(SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END), 0) AS cancelledTransactions
                FROM transactions
                """
        );
        return ResponseEntity.ok(ApiResponse.success(row));
    }
}

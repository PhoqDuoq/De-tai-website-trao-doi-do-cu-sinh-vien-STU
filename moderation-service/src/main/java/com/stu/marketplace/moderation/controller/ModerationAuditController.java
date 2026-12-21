package com.stu.marketplace.moderation.controller;

import com.stu.marketplace.common.client.InternalServiceClient;
import com.stu.marketplace.common.dto.ApiResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/v1/moderation")
@PreAuthorize("hasAnyRole('MODERATOR', 'ADMIN')")
@RequiredArgsConstructor
public class ModerationAuditController {

    private final JdbcTemplate jdbcTemplate;
    private final InternalServiceClient internalClient;

    @Value("${stu.services.identity-url:http://localhost:8081}")
    private String identityServiceUrl;

    @Value("${stu.services.listing-url:http://localhost:8082}")
    private String listingServiceUrl;

    @Value("${stu.services.transaction-url:http://localhost:8084}")
    private String transactionServiceUrl;

    @GetMapping("/audit-logs")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getAuditLogs(
            @RequestParam(required = false) String actionType) {
        StringBuilder sql = new StringBuilder("""
                SELECT id, moderator_id AS moderatorId, action_type AS actionType,
                       target_type AS targetType, target_id AS targetId, reason, created_at AS createdAt
                FROM moderation_audit_logs
                WHERE 1=1
                """);
        List<Object> params = new ArrayList<>();
        if (actionType != null && !actionType.isBlank() && !"ALL".equalsIgnoreCase(actionType)) {
            sql.append(" AND action_type = ? ");
            params.add(actionType.trim());
        }
        sql.append(" ORDER BY id DESC LIMIT 200 ");

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(sql.toString(), params.toArray());
        if (!rows.isEmpty()) {
            Set<Long> modIds = new LinkedHashSet<>();
            for (Map<String, Object> r : rows) {
                Long mid = InternalServiceClient.toLong(r.get("moderatorId"));
                if (mid != null) modIds.add(mid);
            }
            Map<String, Object> usersById = modIds.isEmpty() ? Collections.emptyMap()
                    : internalClient.getMap(identityServiceUrl + "/internal/users/batch?ids=" + InternalServiceClient.joinIds(modIds));
            for (Map<String, Object> r : rows) {
                Object uObj = usersById.get(String.valueOf(r.get("moderatorId")));
                if (uObj instanceof Map<?, ?> u) {
                    r.put("moderatorName", u.get("fullName"));
                    r.put("moderatorCode", u.get("studentCode"));
                    r.put("moderatorRole", u.get("role"));
                }
            }
        }
        return ResponseEntity.ok(ApiResponse.success(rows));
    }

    @GetMapping("/stats")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getModerationStats() {
        Map<String, Object> verifStats = internalClient.getMap(identityServiceUrl + "/internal/users/stats");
        Map<String, Object> listingStats = internalClient.getMap(listingServiceUrl + "/internal/listings/stats");
        Map<String, Object> txStats = internalClient.getMap(transactionServiceUrl + "/internal/transactions/stats");

        Map<String, Object> reportRow = jdbcTemplate.queryForMap(
                """
                SELECT COALESCE(SUM(CASE WHEN status IN ('PENDING', 'INVESTIGATING') THEN 1 ELSE 0 END), 0) AS pendingReports,
                       COALESCE(SUM(CASE WHEN status = 'RESOLVED' THEN 1 ELSE 0 END), 0) AS resolvedReports
                FROM reports
                """
        );
        Map<String, Object> kwRow = jdbcTemplate.queryForMap(
                """
                SELECT COUNT(*) AS totalKeywords,
                       COALESCE(SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END), 0) AS activeKeywords
                FROM forbidden_keywords
                """
        );
        Long totalLogs = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM moderation_audit_logs", Long.class);

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("pendingVerifications", num(verifStats.get("pendingVerifications")));
        data.put("approvedVerifications", num(verifStats.get("approvedVerifications")));
        data.put("pendingListings", num(listingStats.get("pendingListings")));
        data.put("abnormalPriceListings", num(listingStats.get("abnormalPriceListings")));
        data.put("pendingReports", num(reportRow.get("pendingReports")));
        data.put("resolvedReports", num(reportRow.get("resolvedReports")));
        data.put("totalKeywords", num(kwRow.get("totalKeywords")));
        data.put("activeKeywords", num(kwRow.get("activeKeywords")));
        data.put("totalTransactions", num(txStats.get("totalTransactions")));
        data.put("activeTransactions", num(txStats.get("activeTransactions")));
        data.put("disputedTransactions", num(txStats.get("disputedTransactions")));
        data.put("completedTransactions", num(txStats.get("completedTransactions")));
        data.put("totalModerationLogs", totalLogs != null ? totalLogs : 0L);

        return ResponseEntity.ok(ApiResponse.success(data));
    }

    private static long num(Object o) {
        return o instanceof Number n ? n.longValue() : 0L;
    }
}

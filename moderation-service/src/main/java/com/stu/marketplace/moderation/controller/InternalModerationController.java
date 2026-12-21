package com.stu.marketplace.moderation.controller;

import com.stu.marketplace.common.client.InternalServiceClient;
import com.stu.marketplace.common.dto.ApiResponse;
import com.stu.marketplace.common.util.VietnameseKeywordMatcher;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/internal")
@RequiredArgsConstructor
public class InternalModerationController {

    private final JdbcTemplate jdbcTemplate;

    @PostMapping("/keywords/check")
    public ResponseEntity<ApiResponse<Map<String, Object>>> checkKeywords(@RequestBody Map<String, Object> body) {
        String text = body.get("text") != null ? body.get("text").toString() : "";
        List<Map<String, Object>> keywords = jdbcTemplate.queryForList(
                "SELECT keyword, severity, category FROM forbidden_keywords WHERE is_active = 1");
        Map<String, Object> matchedAutoReject = null;
        Map<String, Object> matchedFlag = null;
        for (Map<String, Object> k : keywords) {
            String kw = String.valueOf(k.get("keyword"));
            String sev = String.valueOf(k.get("severity"));
            if (VietnameseKeywordMatcher.matches(text, kw)) {
                if ("AUTO_REJECT".equals(sev) && matchedAutoReject == null) matchedAutoReject = k;
                if ("FLAG_FOR_REVIEW".equals(sev) && matchedFlag == null) matchedFlag = k;
            }
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("matchedAutoReject", matchedAutoReject);
        data.put("matchedFlag", matchedFlag);
        return ResponseEntity.ok(ApiResponse.success(data));
    }

    @GetMapping("/listings/{listingId}/reopen-blocked")
    public ResponseEntity<ApiResponse<Map<String, Object>>> isListingReopenBlocked(@PathVariable Long listingId) {
        List<Map<String, Object>> removed = jdbcTemplate.queryForList(
                "SELECT id FROM reports WHERE target_type = 'LISTING' AND target_id = ? AND status = 'RESOLVED' AND resolution_action = 'CONTENT_REMOVED' LIMIT 1",
                listingId
        );
        List<Map<String, Object>> lastLog = jdbcTemplate.queryForList(
                "SELECT action_type FROM moderation_audit_logs WHERE target_type = 'LISTING' AND target_id = ? AND action_type IN ('HIDE_UNAPPROVED', 'APPROVE_LISTING') ORDER BY id DESC LIMIT 1",
                listingId
        );
        boolean hiddenUnapproved = !lastLog.isEmpty() && "HIDE_UNAPPROVED".equals(String.valueOf(lastLog.get(0).get("action_type")));
        return ResponseEntity.ok(ApiResponse.success(Map.of(
                "removedByModeration", !removed.isEmpty(),
                "hiddenUnapproved", hiddenUnapproved
        )));
    }

    @PostMapping("/moderation-logs")
    public ResponseEntity<ApiResponse<Map<String, Object>>> createModerationLog(@RequestBody Map<String, Object> body) {
        long modId = InternalServiceClient.toLong(body.get("moderatorId")) != null ? InternalServiceClient.toLong(body.get("moderatorId")) : 0L;
        String actionType = body.get("actionType") != null ? body.get("actionType").toString() : "SYSTEM_EVENT";
        String targetType = body.get("targetType") != null ? body.get("targetType").toString() : "SYSTEM";
        long targetId = InternalServiceClient.toLong(body.get("targetId")) != null ? InternalServiceClient.toLong(body.get("targetId")) : 0L;
        String reason = body.get("reason") != null ? body.get("reason").toString() : "";
        if (reason.length() > 255) reason = reason.substring(0, 255);

        jdbcTemplate.update(
                "INSERT INTO moderation_audit_logs (moderator_id, action_type, target_type, target_id, reason) VALUES (?, ?, ?, ?, ?)",
                modId, actionType, targetType, targetId, reason
        );
        return ResponseEntity.ok(ApiResponse.success(Map.of("recorded", true)));
    }

    @GetMapping("/moderation/stats")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getModerationLocalStats() {
        Map<String, Object> reportRow = jdbcTemplate.queryForMap(
                """
                SELECT COALESCE(SUM(CASE WHEN status IN ('PENDING', 'INVESTIGATING') THEN 1 ELSE 0 END), 0) AS pendingReports,
                       COALESCE(SUM(CASE WHEN status = 'RESOLVED' THEN 1 ELSE 0 END), 0) AS resolvedReports
                FROM reports
                """
        );
        Map<String, Object> kwRow = jdbcTemplate.queryForMap(
                "SELECT COUNT(*) AS totalKeywords, COALESCE(SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END), 0) AS activeKeywords FROM forbidden_keywords"
        );
        Long totalLogs = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM moderation_audit_logs", Long.class);
        Map<String, Object> data = new LinkedHashMap<>(reportRow);
        data.putAll(kwRow);
        data.put("totalModerationLogs", totalLogs != null ? totalLogs : 0L);
        return ResponseEntity.ok(ApiResponse.success(data));
    }
}

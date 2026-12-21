package com.stu.marketplace.interaction.controller;

import com.stu.marketplace.common.dto.ApiResponse;
import com.stu.marketplace.interaction.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/v1/notifications")
@RequiredArgsConstructor
public class NotificationController {

    private final JdbcTemplate jdbcTemplate;

    @GetMapping
    public ResponseEntity<ApiResponse<Map<String, Object>>> getNotifications(@AuthenticationPrincipal UserPrincipal principal) {
        if (principal == null) return fail(401, "Chưa đăng nhập");

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT id, user_id, title, content, type, reference_id, link_url, is_read, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC",
                principal.getId()
        );
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> r : rows) {
            Map<String, Object> m = new LinkedHashMap<>(r);
            m.put("userId", r.get("user_id"));
            m.put("referenceId", r.get("reference_id"));
            m.put("linkUrl", r.get("link_url"));
            m.put("isRead", r.get("is_read"));
            m.put("createdAt", r.get("created_at"));
            out.add(m);
        }

        Long unread = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM notifications WHERE user_id = ? AND is_read = 0",
                Long.class, principal.getId()
        );

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("notifications", out);
        data.put("unreadCount", unread != null ? unread : 0L);
        return ResponseEntity.ok(ApiResponse.success(data));
    }

    @PatchMapping("/{id}/read")
    public ResponseEntity<ApiResponse<Map<String, Object>>> markAsRead(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id) {
        if (principal == null) return fail(401, "Chưa đăng nhập");
        jdbcTemplate.update("UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?", id, principal.getId());
        return ResponseEntity.ok(ApiResponse.success("Đã đánh dấu đã đọc", Map.of("id", id, "is_read", 1)));
    }

    @PatchMapping("/mark-all-read")
    public ResponseEntity<ApiResponse<Void>> markAllAsRead(@AuthenticationPrincipal UserPrincipal principal) {
        if (principal == null) return fail(401, "Chưa đăng nhập");
        jdbcTemplate.update("UPDATE notifications SET is_read = 1 WHERE user_id = ?", principal.getId());
        return ResponseEntity.ok(ApiResponse.success("Đã đánh dấu tất cả là đã đọc", null));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteNotification(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id) {
        if (principal == null) return fail(401, "Chưa đăng nhập");
        jdbcTemplate.update("DELETE FROM notifications WHERE id = ? AND user_id = ?", id, principal.getId());
        return ResponseEntity.ok(ApiResponse.success("Đã xóa thông báo", null));
    }

    private static <T> ResponseEntity<ApiResponse<T>> fail(int status, String message) {
        return ResponseEntity.status(status).body(ApiResponse.<T>builder().success(false).code(status).message(message).build());
    }
}

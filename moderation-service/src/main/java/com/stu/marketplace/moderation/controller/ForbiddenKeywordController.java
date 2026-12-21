package com.stu.marketplace.moderation.controller;

import com.stu.marketplace.common.dto.ApiResponse;
import com.stu.marketplace.common.util.VietnameseKeywordMatcher;
import com.stu.marketplace.moderation.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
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

@RestController
@RequestMapping("/api/v1/moderation/keywords")
@RequiredArgsConstructor
public class ForbiddenKeywordController {

    private final JdbcTemplate jdbcTemplate;

    @GetMapping
    @PreAuthorize("hasAnyRole('MODERATOR', 'ADMIN')")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getAllKeywords() {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT id, keyword, category, severity, is_active AS isActive, created_at AS createdAt
                FROM forbidden_keywords
                ORDER BY is_active DESC, id DESC
                """
        );
        return ResponseEntity.ok(ApiResponse.success(rows));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('MODERATOR', 'ADMIN')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> addKeyword(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody Map<String, Object> body) {
        String cleanKw = body.get("keyword") != null ? body.get("keyword").toString().trim().toLowerCase(Locale.ROOT) : "";
        if (cleanKw.length() < 2 || cleanKw.length() > 100) {
            return fail(400, "Từ khóa cấm phải dài từ 2 đến 100 ký tự để tránh chặn nhầm tin đăng hợp lệ");
        }
        String category = body.get("category") != null && !body.get("category").toString().isBlank()
                ? body.get("category").toString().trim() : "PROHIBITED_ITEM";
        String severity = "AUTO_REJECT".equalsIgnoreCase(String.valueOf(body.get("severity")))
                ? "AUTO_REJECT" : "FLAG_FOR_REVIEW";
        int activeInt = body.get("isActive") == null || parseBool(body.get("isActive")) ? 1 : 0;

        try {
            KeyHolder kh = new GeneratedKeyHolder();
            jdbcTemplate.update(con -> {
                PreparedStatement ps = con.prepareStatement(
                        "INSERT INTO forbidden_keywords (keyword, category, severity, is_active) VALUES (?, ?, ?, ?)",
                        Statement.RETURN_GENERATED_KEYS
                );
                ps.setString(1, cleanKw);
                ps.setString(2, category);
                ps.setString(3, severity);
                ps.setInt(4, activeInt);
                return ps;
            }, kh);
            long newId = kh.getKey().longValue();

            jdbcTemplate.update(
                    "INSERT INTO moderation_audit_logs (moderator_id, action_type, target_type, target_id, reason) VALUES (?, 'ADD_FORBIDDEN_KEYWORD', 'KEYWORD', ?, ?)",
                    principal.getId(), newId, "Thêm từ khóa cấm \"" + cleanKw + "\" (" + severity + ")"
            );

            Map<String, Object> data = new LinkedHashMap<>();
            data.put("id", newId);
            data.put("keyword", cleanKw);
            data.put("category", category);
            data.put("severity", severity);
            data.put("isActive", activeInt);
            return ResponseEntity.status(HttpStatus.CREATED)
                    .body(ApiResponse.created("Đã thêm từ khóa cấm vào bộ lọc STU!", data));
        } catch (DuplicateKeyException ex) {
            return fail(409, "Từ khóa \"" + cleanKw + "\" đã tồn tại trong danh sách bộ lọc");
        }
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('MODERATOR', 'ADMIN')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> updateKeyword(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        if (id == null || id <= 0) return fail(400, "Mã từ khóa không hợp lệ");
        List<Map<String, Object>> existing = jdbcTemplate.queryForList("SELECT * FROM forbidden_keywords WHERE id = ?", id);
        if (existing.isEmpty()) return fail(404, "Không tìm thấy từ khóa cần cập nhật");
        Map<String, Object> cur = existing.get(0);

        String nextKw = body.containsKey("keyword") && body.get("keyword") != null
                ? body.get("keyword").toString().trim().toLowerCase(Locale.ROOT)
                : String.valueOf(cur.get("keyword"));
        if (nextKw.length() < 2 || nextKw.length() > 100) {
            return fail(400, "Từ khóa cấm phải dài từ 2 đến 100 ký tự");
        }
        String nextCat = body.containsKey("category") && body.get("category") != null
                ? body.get("category").toString().trim() : String.valueOf(cur.get("category"));
        String nextSev = body.containsKey("severity") && body.get("severity") != null
                ? ("AUTO_REJECT".equalsIgnoreCase(body.get("severity").toString()) ? "AUTO_REJECT" : "FLAG_FOR_REVIEW")
                : String.valueOf(cur.get("severity"));
        int nextAct = body.containsKey("isActive") && body.get("isActive") != null
                ? (parseBool(body.get("isActive")) ? 1 : 0)
                : (parseBool(cur.get("is_active")) ? 1 : 0);

        try {
            jdbcTemplate.update(
                    "UPDATE forbidden_keywords SET keyword = ?, category = ?, severity = ?, is_active = ? WHERE id = ?",
                    nextKw, nextCat, nextSev, nextAct, id
            );
        } catch (DuplicateKeyException ex) {
            return fail(409, "Từ khóa \"" + nextKw + "\" đã tồn tại trong danh sách bộ lọc");
        }

        jdbcTemplate.update(
                "INSERT INTO moderation_audit_logs (moderator_id, action_type, target_type, target_id, reason) VALUES (?, 'UPDATE_FORBIDDEN_KEYWORD', 'KEYWORD', ?, ?)",
                principal.getId(), id, "Cập nhật từ khóa \"" + nextKw + "\" (" + nextSev + ", active=" + nextAct + ")"
        );

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("id", id);
        data.put("keyword", nextKw);
        data.put("category", nextCat);
        data.put("severity", nextSev);
        data.put("isActive", nextAct);
        return ResponseEntity.ok(ApiResponse.success("Cập nhật từ khóa cấm thành công!", data));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('MODERATOR', 'ADMIN')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> deleteKeyword(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id) {
        if (id == null || id <= 0) return fail(400, "Mã từ khóa không hợp lệ");
        List<Map<String, Object>> existing = jdbcTemplate.queryForList("SELECT keyword FROM forbidden_keywords WHERE id = ?", id);
        if (existing.isEmpty()) return fail(404, "Không tìm thấy từ khóa cần xóa");

        jdbcTemplate.update("DELETE FROM forbidden_keywords WHERE id = ?", id);
        jdbcTemplate.update(
                "INSERT INTO moderation_audit_logs (moderator_id, action_type, target_type, target_id, reason) VALUES (?, 'DELETE_FORBIDDEN_KEYWORD', 'KEYWORD', ?, ?)",
                principal.getId(), id, "Xóa từ khóa cấm \"" + existing.get(0).get("keyword") + "\" khỏi bộ lọc"
        );
        return ResponseEntity.ok(ApiResponse.success("Đã xóa từ khóa khỏi bộ lọc STU!", Map.of("id", id)));
    }

    @PostMapping("/check")
    public ResponseEntity<ApiResponse<Map<String, Object>>> checkContent(@RequestBody Map<String, Object> body) {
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
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("matchedAutoReject", matchedAutoReject);
        res.put("matchedFlag", matchedFlag);
        res.put("blocked", matchedAutoReject != null);
        return ResponseEntity.ok(ApiResponse.success(res));
    }

    private static boolean parseBool(Object o) {
        if (o == null) return false;
        if (o instanceof Boolean b) return b;
        if (o instanceof Number n) return n.intValue() != 0;
        String s = o.toString().trim().toLowerCase(Locale.ROOT);
        return "true".equals(s) || "1".equals(s);
    }

    private static <T> ResponseEntity<ApiResponse<T>> fail(int status, String message) {
        return ResponseEntity.status(status).body(ApiResponse.<T>builder().success(false).code(status).message(message).build());
    }
}

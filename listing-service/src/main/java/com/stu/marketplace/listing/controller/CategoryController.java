package com.stu.marketplace.listing.controller;

import com.stu.marketplace.common.client.InternalServiceClient;
import com.stu.marketplace.common.dto.ApiResponse;
import com.stu.marketplace.listing.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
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
import java.text.Normalizer;
import java.util.*;

@RestController
@RequiredArgsConstructor
public class CategoryController {

    private final JdbcTemplate jdbcTemplate;
    private final InternalServiceClient internalClient;

    @Value("${stu.services.identity-url:http://localhost:8081}")
    private String identityServiceUrl;

    @GetMapping("/api/v1/categories")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getAllCategories() {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT id, parent_id, name, slug, icon_url, sort_order, is_active
                FROM categories
                WHERE is_active = 1
                ORDER BY sort_order ASC, id ASC
                """
        );
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> r : rows) {
            Map<String, Object> m = new LinkedHashMap<>(r);
            m.put("parentId", r.get("parent_id"));
            m.put("iconUrl", r.get("icon_url"));
            m.put("sortOrder", r.get("sort_order"));
            m.put("isActive", r.get("is_active"));
            out.add(m);
        }
        return ResponseEntity.ok(ApiResponse.success(out));
    }

    @GetMapping("/api/v1/categories/{id}")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getCategoryById(@PathVariable Long id) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT id, parent_id AS parentId, name, slug, icon_url AS iconUrl, sort_order AS sortOrder, is_active AS isActive, created_at AS createdAt FROM categories WHERE id = ?",
                id
        );
        if (rows.isEmpty()) return fail(404, "Không tìm thấy danh mục hàng hóa");
        return ResponseEntity.ok(ApiResponse.success(rows.get(0)));
    }

    @GetMapping("/api/v1/admin/categories")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getAdminCategories() {
        List<Map<String, Object>> categories = jdbcTemplate.queryForList(
                """
                SELECT c.id, c.parent_id AS parentId, c.name, c.slug, c.icon_url AS iconUrl,
                       c.sort_order AS sortOrder, c.is_active AS isActive, c.created_at AS createdAt,
                       COUNT(l.id) AS listingCount
                FROM categories c
                LEFT JOIN listings l ON l.category_id = c.id
                GROUP BY c.id, c.parent_id, c.name, c.slug, c.icon_url, c.sort_order, c.is_active, c.created_at
                ORDER BY c.sort_order ASC, c.id ASC
                """
        );
        return ResponseEntity.ok(ApiResponse.success(categories));
    }

    @SuppressWarnings("unchecked")
    @GetMapping("/api/v1/admin/categories/{id}/listings")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getAdminCategoryListings(@PathVariable Long id) {
        if (id == null || id <= 0) return fail(400, "ID danh mục không hợp lệ.");

        List<Map<String, Object>> catRows = jdbcTemplate.queryForList(
                "SELECT id, name, slug, sort_order AS sortOrder, is_active AS isActive FROM categories WHERE id = ?",
                id
        );
        if (catRows.isEmpty()) return fail(404, "Không tìm thấy danh mục hàng hóa.");

        List<Map<String, Object>> listings = jdbcTemplate.queryForList(
                """
                SELECT l.id, l.seller_id AS sellerId, l.category_id AS categoryId, l.title, l.price,
                       l.item_condition AS itemCondition, l.status, l.created_at AS createdAt,
                       (SELECT image_url FROM listing_images WHERE listing_id = l.id ORDER BY display_order ASC LIMIT 1) AS primaryImageUrl
                FROM listings l
                WHERE l.category_id = ?
                ORDER BY l.created_at DESC, l.id DESC
                """,
                id
        );

        Set<Long> sellerIds = new LinkedHashSet<>();
        for (Map<String, Object> l : listings) {
            Long sid = InternalServiceClient.toLong(l.get("sellerId"));
            if (sid != null) sellerIds.add(sid);
        }
        Map<String, Object> usersById = sellerIds.isEmpty()
                ? Collections.emptyMap()
                : internalClient.getMap(identityServiceUrl + "/internal/users/batch?ids=" + InternalServiceClient.joinIds(sellerIds));

        for (Map<String, Object> l : listings) {
            Object uObj = usersById.get(String.valueOf(l.get("sellerId")));
            if (uObj instanceof Map<?, ?> u) {
                l.put("sellerName", u.get("fullName"));
                l.put("sellerStudentCode", u.get("studentCode"));
                l.put("sellerEmail", u.get("email"));
            }
        }

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("category", catRows.get(0));
        data.put("listings", listings);
        data.put("total", listings.size());
        return ResponseEntity.ok(ApiResponse.success(data));
    }

    @PostMapping({"/api/v1/admin/categories", "/api/v1/categories"})
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> createCategory(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody Map<String, Object> body) {
        String cleanName = body.get("name") != null ? body.get("name").toString().trim() : "";
        if (cleanName.length() < 2 || cleanName.length() > 100) {
            return fail(400, "Tên danh mục phải dài từ 2 đến 100 ký tự");
        }
        String rawSlug = body.get("slug") != null ? body.get("slug").toString().trim() : "";
        String finalSlug = !rawSlug.isEmpty() ? rawSlug : toSlug(cleanName);
        if (finalSlug.isEmpty() || !finalSlug.matches("^[a-z0-9-]+$")) {
            return fail(400, "Đường dẫn slug chỉ được chứa chữ thường không dấu, số và dấu gạch ngang (-)");
        }
        int finalSort = parseSortOrder(body.get("sortOrder"), 10);
        if (finalSort < 0 || finalSort > 9999) {
            return fail(400, "Thứ tự hiển thị phải là số nguyên không âm (0 - 9999)");
        }
        int finalActive = body.get("isActive") != null ? (parseBool(body.get("isActive")) ? 1 : 0) : 1;
        String iconUrl = body.get("iconUrl") != null && !body.get("iconUrl").toString().isBlank() ? body.get("iconUrl").toString().trim() : null;

        try {
            KeyHolder kh = new GeneratedKeyHolder();
            jdbcTemplate.update(con -> {
                PreparedStatement ps = con.prepareStatement(
                        "INSERT INTO categories (name, slug, sort_order, is_active, icon_url) VALUES (?, ?, ?, ?, ?)",
                        Statement.RETURN_GENERATED_KEYS
                );
                ps.setString(1, cleanName);
                ps.setString(2, finalSlug);
                ps.setInt(3, finalSort);
                ps.setInt(4, finalActive);
                ps.setString(5, iconUrl);
                return ps;
            }, kh);
            long newId = kh.getKey().longValue();

            recordAuditLog(principal, "ADD_CATEGORY", "CATEGORY", String.valueOf(newId),
                    "Thêm danh mục hàng hóa mới: \"" + cleanName + "\" (slug: " + finalSlug + ")");

            Map<String, Object> data = new LinkedHashMap<>();
            data.put("id", newId);
            data.put("name", cleanName);
            data.put("slug", finalSlug);
            data.put("sortOrder", finalSort);
            data.put("isActive", finalActive);
            return ResponseEntity.status(HttpStatus.CREATED)
                    .body(ApiResponse.created("Thêm danh mục mới thành công!", data));
        } catch (DuplicateKeyException ex) {
            return fail(409, "Đường dẫn slug \"" + finalSlug + "\" đã tồn tại trên hệ thống, vui lòng chọn tên hoặc slug khác");
        }
    }

    @PutMapping("/api/v1/admin/categories/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> updateCategory(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        if (id == null || id <= 0) return fail(400, "Mã danh mục không hợp lệ");
        List<Map<String, Object>> existing = jdbcTemplate.queryForList("SELECT id, name FROM categories WHERE id = ?", id);
        if (existing.isEmpty()) return fail(404, "Không tìm thấy danh mục cần cập nhật");

        String cleanName = body.get("name") != null ? body.get("name").toString().trim() : "";
        if (cleanName.length() < 2 || cleanName.length() > 100) {
            return fail(400, "Tên danh mục phải dài từ 2 đến 100 ký tự");
        }
        String rawSlug = body.get("slug") != null ? body.get("slug").toString().trim() : "";
        String finalSlug = !rawSlug.isEmpty() ? rawSlug : toSlug(cleanName);
        if (finalSlug.isEmpty() || !finalSlug.matches("^[a-z0-9-]+$")) {
            return fail(400, "Đường dẫn slug chỉ được chứa chữ thường không dấu, số và dấu gạch ngang (-)");
        }
        int finalSort = parseSortOrder(body.get("sortOrder"), 0);
        if (finalSort < 0 || finalSort > 9999) {
            return fail(400, "Thứ tự hiển thị phải là số nguyên không âm (0 - 9999)");
        }
        int finalActive = parseBool(body.get("isActive")) ? 1 : 0;
        String iconUrl = body.get("iconUrl") != null && !body.get("iconUrl").toString().isBlank() ? body.get("iconUrl").toString().trim() : null;

        try {
            jdbcTemplate.update(
                    "UPDATE categories SET name = ?, slug = ?, sort_order = ?, is_active = ?, icon_url = ? WHERE id = ?",
                    cleanName, finalSlug, finalSort, finalActive, iconUrl, id
            );
        } catch (DuplicateKeyException ex) {
            return fail(409, "Đường dẫn slug \"" + finalSlug + "\" đã được dùng bởi danh mục khác");
        }

        recordAuditLog(principal, "UPDATE_CATEGORY", "CATEGORY", String.valueOf(id),
                "Cập nhật thông tin danh mục #" + id + " thành \"" + cleanName + "\" (slug: " + finalSlug + ")");

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("id", id);
        data.put("name", cleanName);
        data.put("slug", finalSlug);
        data.put("sortOrder", finalSort);
        data.put("isActive", finalActive);
        return ResponseEntity.ok(ApiResponse.success("Cập nhật danh mục thành công!", data));
    }

    @PatchMapping("/api/v1/admin/categories/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> toggleCategoryStatus(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        if (id == null || id <= 0) return fail(400, "Mã danh mục không hợp lệ");
        if (!body.containsKey("isActive") || body.get("isActive") == null) {
            return fail(400, "Thiếu trạng thái kích hoạt (isActive)");
        }
        List<Map<String, Object>> existing = jdbcTemplate.queryForList("SELECT id, name FROM categories WHERE id = ?", id);
        if (existing.isEmpty()) return fail(404, "Không tìm thấy danh mục");

        boolean active = parseBool(body.get("isActive"));
        int activeInt = active ? 1 : 0;
        jdbcTemplate.update("UPDATE categories SET is_active = ? WHERE id = ?", activeInt, id);

        recordAuditLog(principal, "TOGGLE_CATEGORY_STATUS", "CATEGORY", String.valueOf(id),
                (active ? "Hiển thị" : "Ẩn") + " danh mục #" + id + " (\"" + existing.get(0).get("name") + "\")");

        return ResponseEntity.ok(ApiResponse.success("Cập nhật trạng thái danh mục thành công!",
                Map.of("id", id, "isActive", activeInt)));
    }

    @DeleteMapping("/api/v1/admin/categories/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Void>> deleteCategoryDisabled(@PathVariable Long id) {
        return fail(405, "Chức năng xóa danh mục hàng hóa đã bị vô hiệu hóa. Vui lòng sử dụng chức năng ẩn/hiển thị danh mục để bảo toàn dữ liệu.");
    }

    private void recordAuditLog(UserPrincipal actor, String action, String targetType, String targetId, String details) {
        if (actor == null) return;
        internalClient.post(identityServiceUrl + "/internal/audit-logs", Map.of(
                "actorId", actor.getId(),
                "actorName", actor.getFullName() != null ? actor.getFullName() : "Admin STU",
                "actorRole", actor.getRole() != null ? actor.getRole() : "ADMIN",
                "action", action,
                "targetType", targetType,
                "targetId", targetId,
                "details", details
        ));
    }

    private static String toSlug(String input) {
        String norm = Normalizer.normalize(input.toLowerCase(Locale.ROOT).replace('đ', 'd'), Normalizer.Form.NFD)
                .replaceAll("\\p{InCombiningDiacriticalMarks}+", "");
        return norm.replaceAll("[^a-z0-9]+", "-").replaceAll("^-+|-+$", "");
    }

    private static int parseSortOrder(Object obj, int def) {
        if (obj == null || obj.toString().isBlank()) return def;
        try {
            double d = Double.parseDouble(obj.toString().trim());
            if (d != Math.floor(d)) return -1;
            return (int) d;
        } catch (Exception e) {
            return -1;
        }
    }

    private static boolean parseBool(Object obj) {
        if (obj == null) return false;
        if (obj instanceof Boolean b) return b;
        if (obj instanceof Number n) return n.intValue() != 0;
        String s = obj.toString().trim().toLowerCase(Locale.ROOT);
        return "true".equals(s) || "1".equals(s);
    }

    private static <T> ResponseEntity<ApiResponse<T>> fail(int status, String message) {
        return ResponseEntity.status(status).body(ApiResponse.<T>builder().success(false).code(status).message(message).build());
    }
}

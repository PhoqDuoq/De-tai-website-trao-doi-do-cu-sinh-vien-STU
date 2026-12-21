package com.stu.marketplace.listing.controller;

import com.stu.marketplace.common.dto.ApiResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/internal/listings")
@RequiredArgsConstructor
public class InternalListingController {

    private final JdbcTemplate jdbcTemplate;

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getListingById(@PathVariable Long id) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT l.id, l.seller_id AS sellerId, l.category_id AS categoryId, l.title, l.description,
                       l.price, l.item_condition AS itemCondition, l.status, l.is_boosted AS isBoosted,
                       l.location_notes AS locationNotes, l.created_at AS createdAt,
                       c.name AS categoryName,
                       (SELECT image_url FROM listing_images WHERE listing_id = l.id ORDER BY display_order ASC LIMIT 1) AS primaryImageUrl
                FROM listings l
                LEFT JOIN categories c ON l.category_id = c.id
                WHERE l.id = ? LIMIT 1
                """,
                id
        );
        if (rows.isEmpty()) return ResponseEntity.ok(ApiResponse.success(Collections.emptyMap()));
        return ResponseEntity.ok(ApiResponse.success(rows.get(0)));
    }

    @GetMapping("/batch")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getListingsBatch(@RequestParam(required = false) String ids) {
        if (ids == null || ids.isBlank()) return ResponseEntity.ok(ApiResponse.success(Collections.emptyMap()));
        List<Long> idList = Arrays.stream(ids.split(","))
                .map(String::trim)
                .filter(s -> s.matches("\\d+"))
                .map(Long::parseLong)
                .distinct()
                .toList();
        if (idList.isEmpty()) return ResponseEntity.ok(ApiResponse.success(Collections.emptyMap()));

        String ph = String.join(",", Collections.nCopies(idList.size(), "?"));
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT l.id, l.seller_id AS sellerId, l.category_id AS categoryId, l.title, l.description, l.price, " +
                "l.item_condition AS itemCondition, l.status, l.is_boosted AS isBoosted, l.location_notes AS locationNotes, l.created_at AS createdAt, " +
                "c.name AS categoryName, " +
                "(SELECT image_url FROM listing_images WHERE listing_id = l.id ORDER BY display_order ASC LIMIT 1) AS primaryImageUrl " +
                "FROM listings l LEFT JOIN categories c ON l.category_id = c.id WHERE l.id IN (" + ph + ")",
                idList.toArray()
        );
        Map<String, Object> byId = new LinkedHashMap<>();
        for (Map<String, Object> r : rows) {
            byId.put(String.valueOf(r.get("id")), r);
        }
        return ResponseEntity.ok(ApiResponse.success(byId));
    }

    @GetMapping("/seller/{sellerId}")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getPublicSellerListings(@PathVariable Long sellerId) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT l.id, l.seller_id AS sellerId, l.category_id AS categoryId, l.title, l.price,
                       l.item_condition AS itemCondition, l.status, l.is_boosted AS isBoosted,
                       l.location_notes AS locationNotes, l.created_at AS createdAt,
                       c.name AS categoryName,
                       (SELECT image_url FROM listing_images WHERE listing_id = l.id ORDER BY display_order ASC LIMIT 1) AS primaryImageUrl
                FROM listings l
                LEFT JOIN categories c ON l.category_id = c.id
                WHERE l.seller_id = ? AND l.status = 'ACTIVE'
                ORDER BY l.is_boosted DESC, l.id DESC
                """,
                sellerId
        );
        return ResponseEntity.ok(ApiResponse.success(rows));
    }

    @GetMapping("/seller/{sellerId}/stats")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getSellerStats(@PathVariable Long sellerId) {
        Map<String, Object> row = jdbcTemplate.queryForMap(
                """
                SELECT COUNT(*) AS totalListings,
                       COALESCE(SUM(CASE WHEN status = 'ACTIVE' THEN 1 ELSE 0 END), 0) AS activeListings
                FROM listings WHERE seller_id = ?
                """,
                sellerId
        );
        return ResponseEntity.ok(ApiResponse.success(row));
    }

    @GetMapping("/stats")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getGlobalStats() {
        Map<String, Object> kpi = jdbcTemplate.queryForMap(
                """
                SELECT COUNT(*) AS totalListings,
                       COALESCE(SUM(CASE WHEN status = 'ACTIVE' THEN 1 ELSE 0 END), 0) AS activeListings,
                       COALESCE(SUM(CASE WHEN status = 'PENDING_APPROVAL' THEN 1 ELSE 0 END), 0) AS pendingListings,
                       COALESCE(SUM(CASE WHEN status = 'SOLD' THEN 1 ELSE 0 END), 0) AS soldListings,
                       COALESCE(SUM(CASE WHEN status = 'HIDDEN' THEN 1 ELSE 0 END), 0) AS hiddenListings,
                       COALESCE(SUM(CASE WHEN is_boosted = 1 THEN 1 ELSE 0 END), 0) AS boostedListings,
                       COALESCE(SUM(CASE WHEN price >= 10000000 AND status IN ('PENDING_APPROVAL', 'ACTIVE') THEN 1 ELSE 0 END), 0) AS abnormalPriceListings
                FROM listings
                """
        );
        List<Map<String, Object>> categories = jdbcTemplate.queryForList(
                """
                SELECT c.id, c.name, COUNT(l.id) AS listingCount
                FROM categories c
                LEFT JOIN listings l ON l.category_id = c.id
                GROUP BY c.id, c.name
                ORDER BY listingCount DESC
                """
        );
        List<Map<String, Object>> locations = jdbcTemplate.queryForList(
                """
                SELECT COALESCE(location_notes, 'Khuôn viên trường STU (180 Cao Lỗ)') AS location, COUNT(*) AS count
                FROM listings
                WHERE location_notes IS NOT NULL AND location_notes != ''
                GROUP BY location_notes
                ORDER BY count DESC
                LIMIT 10
                """
        );
        List<Map<String, Object>> topSellers = jdbcTemplate.queryForList(
                """
                SELECT seller_id AS sellerId, COUNT(*) AS listingCount
                FROM listings
                GROUP BY seller_id
                ORDER BY listingCount DESC
                LIMIT 10
                """
        );

        Map<String, Object> data = new LinkedHashMap<>(kpi);
        data.put("categories", categories);
        data.put("locations", locations);
        data.put("topSellers", topSellers);
        return ResponseEntity.ok(ApiResponse.success(data));
    }

    @PatchMapping("/{id}/status-internal")
    public ResponseEntity<ApiResponse<Map<String, Object>>> updateStatusInternal(
            @PathVariable Long id, @RequestBody Map<String, Object> body) {
        String status = body.get("status") != null ? body.get("status").toString().trim().toUpperCase() : "HIDDEN";
        jdbcTemplate.update("UPDATE listings SET status = ?, updated_at = NOW() WHERE id = ?", status, id);
        return ResponseEntity.ok(ApiResponse.success(Map.of("id", id, "status", status)));
    }

    @PatchMapping("/seller/{sellerId}/visibility")
    public ResponseEntity<ApiResponse<Map<String, Object>>> updateSellerVisibility(
            @PathVariable Long sellerId, @RequestBody Map<String, Object> body) {
        String action = body.get("action") != null ? body.get("action").toString().trim().toUpperCase() : "HIDE";
        int updated;
        if ("RESTORE".equals(action)) {
            updated = jdbcTemplate.update("UPDATE listings SET status = 'ACTIVE' WHERE seller_id = ? AND status = 'HIDDEN'", sellerId);
        } else {
            updated = jdbcTemplate.update("UPDATE listings SET status = 'HIDDEN' WHERE seller_id = ? AND status = 'ACTIVE'", sellerId);
        }
        return ResponseEntity.ok(ApiResponse.success(Map.of("sellerId", sellerId, "action", action, "updatedCount", updated)));
    }

    @PatchMapping("/{id}/boost-internal")
    public ResponseEntity<ApiResponse<Map<String, Object>>> boostInternal(
            @PathVariable Long id, @RequestBody Map<String, Object> body) {
        int days = body.get("durationDays") instanceof Number n ? Math.max(1, n.intValue()) : 7;
        jdbcTemplate.update("UPDATE listings SET is_boosted = 1, boosted_until = DATE_ADD(NOW(), INTERVAL ? DAY) WHERE id = ?", days, id);
        return ResponseEntity.ok(ApiResponse.success(Map.of("id", id, "durationDays", days)));
    }
}

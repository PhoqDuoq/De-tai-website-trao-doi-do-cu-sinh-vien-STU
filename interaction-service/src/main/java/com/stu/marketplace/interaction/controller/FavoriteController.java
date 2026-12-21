package com.stu.marketplace.interaction.controller;

import com.stu.marketplace.common.client.InternalServiceClient;
import com.stu.marketplace.common.dto.ApiResponse;
import com.stu.marketplace.interaction.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/v1/favorites")
@RequiredArgsConstructor
public class FavoriteController {

    private final JdbcTemplate jdbcTemplate;
    private final InternalServiceClient internalClient;

    @Value("${stu.services.identity-url:http://localhost:8081}")
    private String identityServiceUrl;

    @Value("${stu.services.listing-url:http://localhost:8082}")
    private String listingServiceUrl;

    @SuppressWarnings("unchecked")
    @GetMapping({"", "/my-favorites"})
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getFavorites(@AuthenticationPrincipal UserPrincipal principal) {
        if (principal == null) return fail(401, "Chưa đăng nhập");

        List<Map<String, Object>> favs = jdbcTemplate.queryForList(
                "SELECT id AS favoriteId, listing_id AS listingId, created_at AS favoritedAt FROM favorites WHERE user_id = ? ORDER BY id DESC",
                principal.getId()
        );
        if (favs.isEmpty()) return ResponseEntity.ok(ApiResponse.success(Collections.emptyList()));

        Set<Long> listingIds = new LinkedHashSet<>();
        for (Map<String, Object> f : favs) {
            Long lid = InternalServiceClient.toLong(f.get("listingId"));
            if (lid != null) listingIds.add(lid);
        }
        Map<String, Object> listingsById = internalClient.getMap(
                listingServiceUrl + "/internal/listings/batch?ids=" + InternalServiceClient.joinIds(listingIds));

        Set<Long> sellerIds = new LinkedHashSet<>();
        for (Object obj : listingsById.values()) {
            if (obj instanceof Map<?, ?> l) {
                Long sid = InternalServiceClient.toLong(l.get("sellerId"));
                if (sid != null) sellerIds.add(sid);
            }
        }
        Map<String, Object> usersById = sellerIds.isEmpty()
                ? Collections.emptyMap()
                : internalClient.getMap(identityServiceUrl + "/internal/users/batch?ids=" + InternalServiceClient.joinIds(sellerIds));

        List<Map<String, Object>> result = new ArrayList<>();
        for (Map<String, Object> f : favs) {
            Object lObj = listingsById.get(String.valueOf(f.get("listingId")));
            if (!(lObj instanceof Map<?, ?> lMap)) continue;
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("favoriteId", f.get("favoriteId"));
            row.put("id", lMap.get("id"));
            row.put("listing_id", lMap.get("id"));
            row.put("listingId", lMap.get("id"));
            row.put("seller_id", lMap.get("sellerId"));
            row.put("sellerId", lMap.get("sellerId"));
            row.put("category_id", lMap.get("categoryId"));
            row.put("categoryId", lMap.get("categoryId"));
            row.put("title", lMap.get("title"));
            row.put("description", lMap.get("description"));
            row.put("price", lMap.get("price"));
            row.put("item_condition", lMap.get("itemCondition"));
            row.put("itemCondition", lMap.get("itemCondition"));
            row.put("status", lMap.get("status"));
            row.put("is_boosted", lMap.get("isBoosted"));
            row.put("isBoosted", lMap.get("isBoosted"));
            row.put("location_notes", lMap.get("locationNotes"));
            row.put("locationNotes", lMap.get("locationNotes"));
            row.put("created_at", lMap.get("createdAt"));
            row.put("createdAt", lMap.get("createdAt"));
            row.put("categoryName", lMap.get("categoryName"));
            row.put("primaryImageUrl", lMap.get("primaryImageUrl"));

            Object uObj = usersById.get(String.valueOf(lMap.get("sellerId")));
            if (uObj instanceof Map<?, ?> u) {
                row.put("sellerName", u.get("fullName"));
                row.put("sellerStudentCode", u.get("studentCode"));
            }
            result.add(row);
        }
        return ResponseEntity.ok(ApiResponse.success(result));
    }

    @GetMapping("/count/{listingId}")
    public ResponseEntity<ApiResponse<Long>> getFavoriteCount(@PathVariable Long listingId) {
        Long cnt = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM favorites WHERE listing_id = ?", Long.class, listingId);
        return ResponseEntity.ok(ApiResponse.success(cnt != null ? cnt : 0L));
    }

    @PostMapping("/{listingId}")
    public ResponseEntity<ApiResponse<Map<String, Object>>> addFavorite(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long listingId) {
        if (principal == null) return fail(401, "Chưa đăng nhập");
        jdbcTemplate.update("INSERT IGNORE INTO favorites (user_id, listing_id) VALUES (?, ?)", principal.getId(), listingId);
        return ResponseEntity.ok(ApiResponse.success("Đã thêm vào danh sách yêu thích!", Map.of("favorited", true)));
    }

    @DeleteMapping("/{listingId}")
    public ResponseEntity<ApiResponse<Map<String, Object>>> removeFavorite(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long listingId) {
        if (principal == null) return fail(401, "Chưa đăng nhập");
        jdbcTemplate.update("DELETE FROM favorites WHERE user_id = ? AND listing_id = ?", principal.getId(), listingId);
        return ResponseEntity.ok(ApiResponse.success("Đã xóa khỏi danh sách yêu thích!", Map.of("favorited", false)));
    }

    private static <T> ResponseEntity<ApiResponse<T>> fail(int status, String message) {
        return ResponseEntity.status(status).body(ApiResponse.<T>builder().success(false).code(status).message(message).build());
    }
}

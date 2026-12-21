package com.stu.marketplace.listing.controller;

import com.stu.marketplace.common.client.InternalServiceClient;
import com.stu.marketplace.common.dto.ApiResponse;
import com.stu.marketplace.listing.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.sql.PreparedStatement;
import java.sql.Statement;
import java.text.NumberFormat;
import java.util.*;

@RestController
@RequiredArgsConstructor
public class ListingController {

    private static final String FALLBACK_IMAGE = "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600&auto=format&fit=crop&q=80";

    private final JdbcTemplate jdbcTemplate;
    private final InternalServiceClient internalClient;

    @Value("${stu.services.identity-url:http://localhost:8081}")
    private String identityServiceUrl;

    @Value("${stu.services.interaction-url:http://localhost:8083}")
    private String interactionServiceUrl;

    @Value("${stu.services.transaction-url:http://localhost:8084}")
    private String transactionServiceUrl;

    @Value("${stu.services.moderation-url:http://localhost:8085}")
    private String moderationServiceUrl;

    @SuppressWarnings("unchecked")
    @GetMapping("/api/v1/listings")
    public ResponseEntity<ApiResponse<Map<String, Object>>> searchListings(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false) BigDecimal minPrice,
            @RequestParam(required = false) BigDecimal maxPrice,
            @RequestParam(required = false) String condition,
            @RequestParam(required = false) String itemCondition,
            @RequestParam(required = false) String todayOnly,
            @RequestParam(required = false) String dateFilter,
            @RequestParam(defaultValue = "newest") String sortBy,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {

        String searchTerm = firstNonBlank(keyword, search, q);
        String condFilter = firstNonBlank(condition, itemCondition).toUpperCase(Locale.ROOT);
        boolean isTodayFilter = "true".equalsIgnoreCase(todayOnly) || "1".equals(todayOnly)
                || "TODAY".equalsIgnoreCase(dateFilter);

        // Fetch listing IDs currently in open transactions via Transaction Service (strict 1-DB-per-service isolation)
        List<Long> openTxListingIds = internalClient.getLongList(transactionServiceUrl + "/internal/transactions/open-listing-ids");

        StringBuilder where = new StringBuilder(" WHERE l.status IN ('ACTIVE') ");
        List<Object> params = new ArrayList<>();

        if (!openTxListingIds.isEmpty()) {
            String ph = String.join(",", Collections.nCopies(openTxListingIds.size(), "?"));
            where.append(" AND l.id NOT IN (").append(ph).append(") ");
            params.addAll(openTxListingIds);
        }

        if (!searchTerm.isEmpty()) {
            String encoded = URLEncoder.encode(searchTerm, StandardCharsets.UTF_8);
            List<Long> matchingSellerIds = internalClient.getLongList(identityServiceUrl + "/internal/users/search?q=" + encoded);
            String like = "%" + searchTerm + "%";
            if (!matchingSellerIds.isEmpty()) {
                String ph = String.join(",", Collections.nCopies(matchingSellerIds.size(), "?"));
                where.append(" AND (l.title LIKE ? OR l.description LIKE ? OR c.name LIKE ? OR l.location_notes LIKE ? OR l.seller_id IN (")
                        .append(ph).append(")) ");
                params.add(like);
                params.add(like);
                params.add(like);
                params.add(like);
                params.addAll(matchingSellerIds);
            } else {
                where.append(" AND (l.title LIKE ? OR l.description LIKE ? OR c.name LIKE ? OR l.location_notes LIKE ?) ");
                params.add(like);
                params.add(like);
                params.add(like);
                params.add(like);
            }
        }

        if (categoryId != null && categoryId > 0) {
            where.append(" AND l.category_id = ? ");
            params.add(categoryId);
        }
        if (minPrice != null) {
            where.append(" AND l.price >= ? ");
            params.add(minPrice);
        }
        if (maxPrice != null) {
            where.append(" AND l.price <= ? ");
            params.add(maxPrice);
        }
        if (!condFilter.isEmpty() && !"ALL".equals(condFilter)) {
            if ("NEW".equals(condFilter) || "BRAND_NEW".equals(condFilter)) {
                where.append(" AND l.item_condition = 'BRAND_NEW' ");
            } else if ("LIKE_NEW".equals(condFilter)) {
                where.append(" AND l.item_condition = 'LIKE_NEW' ");
            } else if ("USED".equals(condFilter) || "USED_GOOD".equals(condFilter)) {
                where.append(" AND l.item_condition IN ('USED_GOOD', 'USED_FAIR') ");
            } else {
                where.append(" AND l.item_condition = ? ");
                params.add(condFilter);
            }
        }
        if (isTodayFilter) {
            where.append(" AND DATE(l.created_at) = CURDATE() ");
        }

        String orderClause = " ORDER BY l.is_boosted DESC, l.id DESC ";
        if ("price_asc".equalsIgnoreCase(sortBy)) orderClause = " ORDER BY l.price ASC, l.id DESC ";
        else if ("price_desc".equalsIgnoreCase(sortBy)) orderClause = " ORDER BY l.price DESC, l.id DESC ";

        int safeSize = Math.max(1, Math.min(size, 100));
        int safePage = Math.max(0, page);

        List<Object> queryParams = new ArrayList<>(params);
        queryParams.add(safeSize);
        queryParams.add(safePage * safeSize);

        String selectSql = """
                SELECT l.id, l.seller_id AS sellerId, l.category_id AS categoryId, l.title, l.description,
                       l.price, l.item_condition AS itemCondition, l.status, l.is_boosted AS isBoosted,
                       l.location_notes AS locationNotes, l.created_at AS createdAt,
                       c.name AS categoryName,
                       (SELECT image_url FROM listing_images WHERE listing_id = l.id ORDER BY display_order ASC LIMIT 1) AS primaryImageUrl
                FROM listings l
                LEFT JOIN categories c ON l.category_id = c.id
                """ + where + orderClause + " LIMIT ? OFFSET ?";

        List<Map<String, Object>> listings = jdbcTemplate.queryForList(selectSql, queryParams.toArray());

        Long totalObj = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM listings l LEFT JOIN categories c ON l.category_id = c.id " + where,
                Long.class,
                params.toArray()
        );
        long total = totalObj != null ? totalObj : 0L;

        enrichSellers(listings, "sellerId");

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("content", listings);
        resp.put("totalElements", total);
        resp.put("totalPages", (int) Math.ceil((double) total / safeSize));
        resp.put("page", safePage);
        resp.put("size", safeSize);
        return ResponseEntity.ok(ApiResponse.success(resp));
    }

    @GetMapping("/api/v1/listings/my-listings")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getMyListings(@AuthenticationPrincipal UserPrincipal principal) {
        if (principal == null) return fail(401, "Chưa đăng nhập");
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT l.*, c.name AS categoryName,
                       (SELECT image_url FROM listing_images WHERE listing_id = l.id ORDER BY display_order ASC LIMIT 1) AS primaryImageUrl
                FROM listings l
                LEFT JOIN categories c ON l.category_id = c.id
                WHERE l.seller_id = ?
                ORDER BY l.id DESC
                """,
                principal.getId()
        );
        List<Map<String, Object>> enriched = rows.stream().map(ListingController::withCamelAliases).toList();
        return ResponseEntity.ok(ApiResponse.success(Map.of("content", enriched, "totalElements", enriched.size())));
    }

    @GetMapping("/api/v1/listings/pending")
    @PreAuthorize("hasAnyRole('ADMIN', 'MODERATOR')")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getPendingListings() {
        return getModerationListings("PENDING_APPROVAL", null);
    }

    @GetMapping("/api/v1/listings/{id:[0-9]+}")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getListingById(@PathVariable Long id) {
        if (id == null || id <= 0) return fail(400, "Mã bài đăng không hợp lệ");

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT l.*, c.name AS categoryName
                FROM listings l
                LEFT JOIN categories c ON l.category_id = c.id
                WHERE l.id = ?
                """,
                id
        );
        if (rows.isEmpty()) return fail(404, "Không tìm thấy tin đăng");

        Map<String, Object> listing = withCamelAliases(rows.get(0));
        Long sellerId = InternalServiceClient.toLong(listing.get("seller_id"));

        List<Map<String, Object>> images = jdbcTemplate.queryForList(
                "SELECT id, image_url AS imageUrl, display_order AS displayOrder, is_primary AS isPrimary FROM listing_images WHERE listing_id = ? ORDER BY display_order ASC",
                id
        );

        Map<String, Object> seller = sellerId != null
                ? internalClient.getMap(identityServiceUrl + "/internal/users/" + sellerId)
                : Collections.emptyMap();

        listing.put("sellerName", seller.get("fullName"));
        listing.put("sellerStudentCode", seller.get("studentCode"));
        listing.put("sellerFaculty", seller.get("faculty"));
        listing.put("sellerAvatarUrl", seller.get("avatarUrl"));
        listing.put("sellerEmail", seller.get("email"));
        listing.put("sellerPhone", seller.get("phone"));
        listing.put("images", images);
        if (!images.isEmpty()) {
            listing.put("primaryImageUrl", images.get(0).get("imageUrl"));
        }

        if (sellerId != null) {
            listing.put("sellerStats", buildSellerStats(sellerId));
        }

        try {
            jdbcTemplate.update("UPDATE listings SET view_count = view_count + 1 WHERE id = ?", id);
        } catch (Exception ignored) {}

        return ResponseEntity.ok(ApiResponse.success(listing));
    }

    @SuppressWarnings("unchecked")
    @PostMapping("/api/v1/listings")
    public ResponseEntity<ApiResponse<Map<String, Object>>> createListing(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody Map<String, Object> body) {
        if (principal == null) return fail(401, "Chưa đăng nhập");
        ResponseEntity<ApiResponse<Map<String, Object>>> guard = checkVerifiedAndActive(principal);
        if (guard != null) return guard;

        String cleanTitle = body.get("title") != null ? body.get("title").toString().trim() : "";
        String cleanDesc = body.get("description") != null ? body.get("description").toString().trim() : "";
        String cleanPostType = body.get("postType") != null ? body.get("postType").toString().trim().toUpperCase(Locale.ROOT) : "SELL";
        Long catId = InternalServiceClient.toLong(body.get("categoryId"));

        if (!Set.of("SELL", "EXCHANGE", "GIVEAWAY").contains(cleanPostType)) {
            return fail(400, "Hình thức đăng tin không hợp lệ (chỉ chấp nhận SELL, EXCHANGE hoặc GIVEAWAY)");
        }
        if (cleanTitle.length() < 5 || cleanTitle.length() > 200) {
            return fail(400, "Tiêu đề tin đăng phải dài từ 5 đến 200 ký tự");
        }
        if (cleanDesc.length() < 10 || cleanDesc.length() > 5000) {
            return fail(400, "Mô tả sản phẩm phải dài từ 10 đến 5000 ký tự");
        }
        if (catId == null || catId <= 0) {
            return fail(400, "Vui lòng chọn danh mục sản phẩm hợp lệ");
        }

        List<Map<String, Object>> catRows = jdbcTemplate.queryForList("SELECT id, is_active FROM categories WHERE id = ?", catId);
        if (catRows.isEmpty() || !isTruthy(catRows.get(0).get("is_active"))) {
            return fail(400, "Danh mục sản phẩm không tồn tại hoặc đang bị tạm ẩn");
        }

        double rawPrice;
        if ("GIVEAWAY".equals(cleanPostType) || "EXCHANGE".equals(cleanPostType)) {
            rawPrice = 0.0;
        } else {
            Double parsed = parseDouble(body.get("price"));
            if (parsed == null || Double.isNaN(parsed) || Double.isInfinite(parsed) || parsed < 0) {
                return fail(400, "Giá bán không được âm và phải là số hợp lệ");
            }
            rawPrice = parsed;
        }
        if (rawPrice > 500_000_000) {
            return fail(400, "Mức giá vượt quá giới hạn cho phép trên sàn sinh viên STU (tối đa 500.000.000 VNĐ)");
        }
        if ("SELL".equals(cleanPostType) && rawPrice <= 0) {
            return fail(400, "Tin đăng bán cần nhập mức giá lớn hơn 0 VNĐ (hoặc chọn hình thức Trao đổi / Tặng bạn STU)");
        }

        List<?> rawImages = body.get("images") instanceof List<?> l ? l : Collections.emptyList();
        if (rawImages.size() > 5) {
            return fail(400, "Mỗi tin đăng chỉ được phép tải lên tối đa 5 hình ảnh");
        }

        // Screen forbidden keywords via Moderation Service
        Map<String, Object> kwCheck = internalClient.post(moderationServiceUrl + "/internal/keywords/check",
                Map.of("text", cleanTitle + " " + cleanDesc));
        if (kwCheck.get("matchedAutoReject") instanceof Map<?, ?> rej && !rej.isEmpty()) {
            String kw = String.valueOf(rej.get("keyword"));
            String cat = String.valueOf(rej.get("category"));
            internalClient.post(moderationServiceUrl + "/internal/moderation-logs", Map.of(
                    "moderatorId", principal.getId(),
                    "actionType", "AUTO_REJECT_KEYWORD",
                    "targetType", "LISTING",
                    "targetId", 0L,
                    "reason", "Chặn tự động tin đăng chứa từ khóa cấm \"" + kw + "\" (" + cat + ")"
            ));
            return fail(400, "Nội dung tin đăng vi phạm quy chế STU: chứa từ khóa bị cấm \"" + kw + "\". Vui lòng chỉnh sửa trước khi đăng.");
        }

        String itemCondition = body.get("itemCondition") != null ? body.get("itemCondition").toString().trim().toUpperCase(Locale.ROOT) : "USED_GOOD";
        String dbCondition = switch (itemCondition) {
            case "NEW", "BRAND_NEW" -> "BRAND_NEW";
            case "LIKE_NEW" -> "LIKE_NEW";
            case "USED_FAIR" -> "USED_FAIR";
            default -> "USED_GOOD";
        };

        boolean submitForReview = body.get("submitForReview") == null || isTruthy(body.get("submitForReview"));
        String status = submitForReview ? "PENDING_APPROVAL" : "DRAFT";

        String finalLocationNotes = "Khuôn viên trường Đại học Công Nghệ Sài Gòn (STU)";
        if (body.get("locationNotes") != null && !body.get("locationNotes").toString().isBlank()) {
            finalLocationNotes = truncate(body.get("locationNotes").toString().trim(), 255);
        } else if (body.get("campusLocation") != null && !body.get("campusLocation").toString().isBlank()) {
            String cl = body.get("campusLocation").toString().trim();
            String mt = body.get("meetupTime") != null ? body.get("meetupTime").toString().trim() : "";
            finalLocationNotes = truncate(mt.isEmpty() ? cl : (cl + " • " + mt), 255);
        }

        final String locFinal = finalLocationNotes;
        KeyHolder kh = new GeneratedKeyHolder();
        jdbcTemplate.update(con -> {
            PreparedStatement ps = con.prepareStatement(
                    "INSERT INTO listings (seller_id, category_id, title, description, price, item_condition, status, location_notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                    Statement.RETURN_GENERATED_KEYS
            );
            ps.setLong(1, principal.getId());
            ps.setLong(2, catId);
            ps.setString(3, cleanTitle);
            ps.setString(4, cleanDesc);
            ps.setBigDecimal(5, BigDecimal.valueOf(rawPrice));
            ps.setString(6, dbCondition);
            ps.setString(7, status);
            ps.setString(8, locFinal);
            return ps;
        }, kh);
        long listingId = kh.getKey().longValue();

        String matchedFlagKw = null;
        if (kwCheck.get("matchedFlag") instanceof Map<?, ?> flag && !flag.isEmpty()) {
            matchedFlagKw = String.valueOf(flag.get("keyword"));
            internalClient.post(moderationServiceUrl + "/internal/moderation-logs", Map.of(
                    "moderatorId", principal.getId(),
                    "actionType", "FLAG_KEYWORD",
                    "targetType", "LISTING",
                    "targetId", listingId,
                    "reason", "Tin đăng #" + listingId + " chứa từ khóa nhạy cảm \"" + matchedFlagKw + "\" cần kiểm duyệt viên chú ý."
            ));
        }

        if (rawPrice >= 10_000_000) {
            recordAuditLog(principal, "ABNORMAL_PRICE_ALERT", "LISTING", String.valueOf(listingId),
                    "Cảnh báo tin đăng có mức giá bất thường (" + fmtVnd(rawPrice) + " đ): \"" + cleanTitle + "\" - cần Admin kiểm duyệt kỹ.");
        }

        // Notify staff (Admin & Moderator)
        List<Long> staffIds = internalClient.getLongList(identityServiceUrl + "/internal/users/staff-ids");
        String notifTitle = rawPrice >= 10_000_000
                ? "⚠️ Cảnh báo tin giá cao bất thường cần duyệt"
                : matchedFlagKw != null
                ? "⚠️ Tin mới có từ khóa nhạy cảm (\"" + matchedFlagKw + "\")"
                : "Tin đăng mới cần kiểm duyệt";
        String notifContent = "Sinh viên " + principal.getFullName() + " vừa đăng tin #" + listingId
                + " \"" + cleanTitle + "\" (" + fmtVnd(rawPrice) + " đ) đang chờ kiểm duyệt.";
        for (Long sid : staffIds) {
            internalClient.post(interactionServiceUrl + "/internal/notifications", Map.of(
                    "userId", sid,
                    "title", notifTitle,
                    "content", notifContent,
                    "type", "SYSTEM",
                    "linkUrl", sid == 1L ? "/admin/listings" : "/moderator/listings"
            ));
        }

        // Persist valid images (skip ephemeral blob: URLs)
        List<String> validImages = new ArrayList<>();
        for (Object item : rawImages) {
            String u = "";
            if (item instanceof String s) u = s.trim();
            else if (item instanceof Map<?, ?> m) {
                Object v = m.get("url") != null ? m.get("url") : (m.get("previewUrl") != null ? m.get("previewUrl") : m.get("storageKey"));
                if (v != null) u = v.toString().trim();
            }
            if (!u.isEmpty() && !u.startsWith("blob:") && !u.startsWith("uploads/listings/")) {
                validImages.add(u);
            }
        }
        if (!validImages.isEmpty()) {
            for (int i = 0; i < validImages.size(); i++) {
                jdbcTemplate.update(
                        "INSERT INTO listing_images (listing_id, image_url, display_order, is_primary) VALUES (?, ?, ?, ?)",
                        listingId, validImages.get(i), i, i == 0 ? 1 : 0
                );
            }
        } else {
            jdbcTemplate.update(
                    "INSERT INTO listing_images (listing_id, image_url, display_order, is_primary) VALUES (?, ?, 0, 1)",
                    listingId, FALLBACK_IMAGE
            );
        }

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.created("Đăng tin sản phẩm lên sàn STU thành công!",
                        Map.of("id", listingId, "title", cleanTitle, "status", status)));
    }

    @PatchMapping("/api/v1/listings/{id:[0-9]+}/status")
    public ResponseEntity<ApiResponse<Map<String, Object>>> updateStatus(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        if (principal == null) return fail(401, "Chưa đăng nhập");
        ResponseEntity<ApiResponse<Map<String, Object>>> guard = checkVerifiedAndActive(principal);
        if (guard != null) return guard;

        String status = body.get("status") != null ? body.get("status").toString().trim().toUpperCase(Locale.ROOT) : "";
        boolean isStaff = principal.isStaff();
        Set<String> allowedSeller = Set.of("DRAFT", "PENDING_APPROVAL", "ACTIVE", "SOLD", "HIDDEN");
        Set<String> allowedStaff = Set.of("DRAFT", "PENDING_APPROVAL", "ACTIVE", "SOLD", "HIDDEN", "REJECTED", "TRADING", "RESERVED", "EXCHANGED");
        if (status.isEmpty() || !(isStaff ? allowedStaff : allowedSeller).contains(status)) {
            return fail(400, "Trạng thái tin đăng không hợp lệ");
        }

        List<Map<String, Object>> existing = jdbcTemplate.queryForList(
                "SELECT id, seller_id, title, description, status FROM listings WHERE id = ?", id);
        if (existing.isEmpty()) return fail(404, "Không tìm thấy tin đăng");
        Map<String, Object> cur = existing.get(0);
        long sellerId = ((Number) cur.get("seller_id")).longValue();
        String curStatus = String.valueOf(cur.get("status"));

        if (sellerId != principal.getId() && !isStaff) {
            return fail(403, "Bạn không có quyền thay đổi trạng thái bài đăng của người khác");
        }
        if (!isStaff && "SOLD".equals(curStatus)) {
            return fail(400, "Tin đăng đã hoàn tất giao dịch (SOLD) không thể thay đổi trạng thái để bảo toàn lịch sử giao dịch.");
        }
        if (!isStaff && "ACTIVE".equals(status) && Set.of("DRAFT", "PENDING_APPROVAL", "REJECTED").contains(curStatus)) {
            return fail(403, "Tin nháp, chờ duyệt hoặc bị từ chối cần gửi Ban Kiểm Duyệt STU phê duyệt trước khi hiển thị công khai.");
        }
        if (!isStaff && "ACTIVE".equals(status) && "HIDDEN".equals(curStatus)) {
            Map<String, Object> reopenCheck = internalClient.getMap(moderationServiceUrl + "/internal/listings/" + id + "/reopen-blocked");
            if (isTruthy(reopenCheck.get("removedByModeration"))) {
                return fail(403, "Tin đăng này đã bị Ban Kiểm Duyệt STU gỡ do vi phạm quy chế nên không thể tự hiển thị lại.");
            }
            if (isTruthy(reopenCheck.get("hiddenUnapproved"))) {
                return fail(403, "Tin đăng này được ẩn khi chưa qua kiểm duyệt. Vui lòng bấm Chỉnh sửa và gửi Ban Kiểm Duyệt STU phê duyệt trước khi hiển thị công khai.");
            }
        }
        if (!isStaff && Set.of("DRAFT", "HIDDEN").contains(status)) {
            Map<String, Object> txCheck = internalClient.getMap(transactionServiceUrl + "/internal/transactions/listing/" + id + "/has-open?includeRequested=false");
            if (isTruthy(txCheck.get("hasOpen"))) {
                return fail(409, "Tin đăng đang có giao dịch hẹn gặp tại STU nên không thể ẩn hoặc chuyển về nháp.");
            }
        }
        if (!isStaff && "HIDDEN".equals(status) && Set.of("DRAFT", "PENDING_APPROVAL", "REJECTED").contains(curStatus)) {
            internalClient.post(moderationServiceUrl + "/internal/moderation-logs", Map.of(
                    "moderatorId", principal.getId(),
                    "actionType", "HIDE_UNAPPROVED",
                    "targetType", "LISTING",
                    "targetId", id,
                    "reason", "Người bán tạm ẩn tin #" + id + " khi tin ở trạng thái " + curStatus + " (chưa được duyệt công khai)."
            ));
        }
        if ("PENDING_APPROVAL".equals(status)) {
            Map<String, Object> kwCheck = internalClient.post(moderationServiceUrl + "/internal/keywords/check",
                    Map.of("text", cur.get("title") + " " + cur.get("description")));
            if (kwCheck.get("matchedAutoReject") instanceof Map<?, ?> rej && !rej.isEmpty()) {
                return fail(400, "Nội dung tin đăng chứa từ khóa bị cấm \"" + rej.get("keyword") + "\". Vui lòng chỉnh sửa trước khi gửi duyệt.");
            }
        }

        jdbcTemplate.update("UPDATE listings SET status = ?, updated_at = NOW() WHERE id = ?", status, id);
        return ResponseEntity.ok(ApiResponse.success("Cập nhật trạng thái tin thành công", Map.of("id", id, "status", status)));
    }

    @PutMapping("/api/v1/listings/{id:[0-9]+}")
    public ResponseEntity<ApiResponse<Map<String, Object>>> updateListing(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        if (principal == null) return fail(401, "Chưa đăng nhập");
        ResponseEntity<ApiResponse<Map<String, Object>>> guard = checkVerifiedAndActive(principal);
        if (guard != null) return guard;

        List<Map<String, Object>> existing = jdbcTemplate.queryForList(
                "SELECT id, seller_id, title, description, price, status, category_id FROM listings WHERE id = ?", id);
        if (existing.isEmpty()) return fail(404, "Không tìm thấy tin đăng");
        Map<String, Object> cur = existing.get(0);
        long sellerId = ((Number) cur.get("seller_id")).longValue();
        String curStatus = String.valueOf(cur.get("status"));
        boolean isAdmin = principal.isAdmin();

        if (sellerId != principal.getId() && !isAdmin) {
            return fail(403, "Bạn không có quyền chỉnh sửa bài đăng của người khác");
        }
        if (!isAdmin && "SOLD".equals(curStatus)) {
            return fail(400, "Tin đăng đã hoàn tất giao dịch (SOLD) không thể chỉnh sửa nội dung.");
        }
        if (!isAdmin) {
            Map<String, Object> txCheck = internalClient.getMap(transactionServiceUrl + "/internal/transactions/listing/" + id + "/has-open?includeRequested=false");
            if (isTruthy(txCheck.get("hasOpen"))) {
                return fail(409, "Tin đăng đang có giao dịch hẹn gặp tại STU nên không thể chỉnh sửa lúc này.");
            }
        }

        String nextTitle = body.containsKey("title") && body.get("title") != null
                ? body.get("title").toString().trim() : String.valueOf(cur.get("title"));
        String nextDesc = body.containsKey("description") && body.get("description") != null
                ? body.get("description").toString().trim() : String.valueOf(cur.get("description"));
        if (nextTitle.length() < 5 || nextTitle.length() > 200) {
            return fail(400, "Tiêu đề tin đăng phải dài từ 5 đến 200 ký tự");
        }
        if (nextDesc.length() < 10 || nextDesc.length() > 5000) {
            return fail(400, "Mô tả chi tiết đồ dùng phải dài từ 10 đến 5000 ký tự");
        }

        double curPrice = ((Number) cur.get("price")).doubleValue();
        double nextPrice = curPrice;
        if (body.containsKey("price") && body.get("price") != null && !body.get("price").toString().isBlank()) {
            Double parsed = parseDouble(body.get("price"));
            if (parsed == null || Double.isNaN(parsed) || Double.isInfinite(parsed) || parsed < 0) {
                return fail(400, "Giá bán không được âm và phải là số hợp lệ");
            }
            if (parsed > 500_000_000) {
                return fail(400, "Mức giá vượt quá giới hạn cho phép (tối đa 500.000.000 VNĐ)");
            }
            nextPrice = parsed;
        }

        long nextCategoryId = ((Number) cur.get("category_id")).longValue();
        if (body.get("categoryId") != null && !body.get("categoryId").toString().isBlank()) {
            Long parsedCat = InternalServiceClient.toLong(body.get("categoryId"));
            if (parsedCat == null || parsedCat <= 0) return fail(400, "Danh mục sản phẩm không hợp lệ");
            List<Map<String, Object>> catRows = jdbcTemplate.queryForList("SELECT id, is_active FROM categories WHERE id = ?", parsedCat);
            if (catRows.isEmpty() || !isTruthy(catRows.get(0).get("is_active"))) {
                return fail(400, "Danh mục sản phẩm không tồn tại hoặc đang bị tạm ẩn");
            }
            nextCategoryId = parsedCat;
        }

        String nextStatus = curStatus;
        if (body.get("status") != null && !body.get("status").toString().isBlank()) {
            String reqStatus = body.get("status").toString().trim().toUpperCase(Locale.ROOT);
            if (!Set.of("DRAFT", "PENDING_APPROVAL", "ACTIVE", "SOLD", "HIDDEN").contains(reqStatus)) {
                return fail(400, "Trạng thái cập nhật không hợp lệ");
            }
            if (!isAdmin && "ACTIVE".equals(reqStatus) && Set.of("DRAFT", "PENDING_APPROVAL", "REJECTED").contains(curStatus)) {
                return fail(403, "Tin nháp, chờ duyệt hoặc bị từ chối không thể tự chuyển sang Đang hiển thị. Hãy gửi lại Ban Kiểm Duyệt STU.");
            }
            if (!isAdmin && "ACTIVE".equals(reqStatus) && "HIDDEN".equals(curStatus)) {
                Map<String, Object> reopenCheck = internalClient.getMap(moderationServiceUrl + "/internal/listings/" + id + "/reopen-blocked");
                if (isTruthy(reopenCheck.get("removedByModeration"))) {
                    return fail(403, "Tin đăng này đã bị Ban Kiểm Duyệt STU gỡ do vi phạm quy chế nên không thể tự hiển thị lại.");
                }
                if (isTruthy(reopenCheck.get("hiddenUnapproved"))) {
                    return fail(403, "Tin đăng này được ẩn khi chưa qua kiểm duyệt. Vui lòng chọn \"Gửi Ban Kiểm Duyệt STU phê duyệt\" trước khi hiển thị công khai.");
                }
            }
            if (!isAdmin && "HIDDEN".equals(reqStatus) && Set.of("DRAFT", "PENDING_APPROVAL", "REJECTED").contains(curStatus)) {
                internalClient.post(moderationServiceUrl + "/internal/moderation-logs", Map.of(
                        "moderatorId", principal.getId(),
                        "actionType", "HIDE_UNAPPROVED",
                        "targetType", "LISTING",
                        "targetId", id,
                        "reason", "Người bán tạm ẩn tin #" + id + " khi tin ở trạng thái " + curStatus + " (chưa được duyệt công khai)."
                ));
            }
            nextStatus = reqStatus;
        }

        Map<String, Object> kwCheck = internalClient.post(moderationServiceUrl + "/internal/keywords/check",
                Map.of("text", nextTitle + " " + nextDesc));
        if (kwCheck.get("matchedAutoReject") instanceof Map<?, ?> rej && !rej.isEmpty()) {
            internalClient.post(moderationServiceUrl + "/internal/moderation-logs", Map.of(
                    "moderatorId", principal.getId(),
                    "actionType", "AUTO_REJECT_KEYWORD",
                    "targetType", "LISTING",
                    "targetId", id,
                    "reason", "Chặn cập nhật tin #" + id + " chứa từ khóa cấm \"" + rej.get("keyword") + "\" (" + rej.get("category") + ")"
            ));
            return fail(400, "Nội dung chỉnh sửa vi phạm quy chế STU: chứa từ khóa bị cấm \"" + rej.get("keyword") + "\".");
        }
        if (kwCheck.get("matchedFlag") instanceof Map<?, ?> flag && !flag.isEmpty()) {
            internalClient.post(moderationServiceUrl + "/internal/moderation-logs", Map.of(
                    "moderatorId", principal.getId(),
                    "actionType", "FLAG_KEYWORD",
                    "targetType", "LISTING",
                    "targetId", id,
                    "reason", "Tin đăng #" + id + " sau khi chỉnh sửa chứa từ khóa nhạy cảm \"" + flag.get("keyword") + "\"."
            ));
        }

        if (nextPrice >= 10_000_000 && nextPrice != curPrice) {
            recordAuditLog(principal, "ABNORMAL_PRICE_ALERT", "LISTING", String.valueOf(id),
                    "Cảnh báo chỉnh sửa tin #" + id + " lên mức giá cao bất thường (" + fmtVnd(nextPrice) + " đ): \"" + nextTitle + "\".");
        }

        String locationNotes = body.get("locationNotes") != null && !body.get("locationNotes").toString().isBlank()
                ? truncate(body.get("locationNotes").toString().trim(), 255) : null;

        jdbcTemplate.update(
                """
                UPDATE listings
                SET title = ?, description = ?, price = ?, category_id = ?, status = ?,
                    location_notes = COALESCE(?, location_notes), updated_at = NOW()
                WHERE id = ?
                """,
                nextTitle, nextDesc, BigDecimal.valueOf(nextPrice), nextCategoryId, nextStatus, locationNotes, id
        );

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("id", id);
        data.put("title", nextTitle);
        data.put("price", nextPrice);
        data.put("status", nextStatus);
        return ResponseEntity.ok(ApiResponse.success("Cập nhật tin đăng thành công!", data));
    }

    @DeleteMapping("/api/v1/listings/{id:[0-9]+}")
    public ResponseEntity<ApiResponse<Map<String, Object>>> softHideListing(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id) {
        if (principal == null) return fail(401, "Chưa đăng nhập");
        ResponseEntity<ApiResponse<Map<String, Object>>> guard = checkVerifiedAndActive(principal);
        if (guard != null) return guard;

        List<Map<String, Object>> existing = jdbcTemplate.queryForList(
                "SELECT id, seller_id, title, status FROM listings WHERE id = ?", id);
        if (existing.isEmpty()) return fail(404, "Không tìm thấy tin đăng");
        Map<String, Object> cur = existing.get(0);
        long sellerId = ((Number) cur.get("seller_id")).longValue();
        String curStatus = String.valueOf(cur.get("status"));
        boolean isAdmin = principal.isAdmin();

        if (sellerId != principal.getId() && !isAdmin) {
            return fail(403, "Bạn không có quyền ẩn bài đăng của người khác");
        }
        if (!isAdmin && "SOLD".equals(curStatus)) {
            return fail(400, "Tin đăng đã hoàn tất giao dịch (SOLD) không thể ẩn để bảo toàn lịch sử giao dịch.");
        }

        Map<String, Object> txCheck = internalClient.getMap(transactionServiceUrl + "/internal/transactions/listing/" + id + "/has-open?includeRequested=true");
        if (isTruthy(txCheck.get("hasOpen"))) {
            return fail(409, "Không thể ẩn tin đăng vì đang có giao dịch chờ xác nhận hoặc đang diễn ra tại STU. Vui lòng hoàn tất hoặc hủy giao dịch trước.");
        }

        if (!isAdmin && Set.of("DRAFT", "PENDING_APPROVAL", "REJECTED").contains(curStatus)) {
            internalClient.post(moderationServiceUrl + "/internal/moderation-logs", Map.of(
                    "moderatorId", principal.getId(),
                    "actionType", "HIDE_UNAPPROVED",
                    "targetType", "LISTING",
                    "targetId", id,
                    "reason", "Người bán tạm ẩn tin #" + id + " khi tin ở trạng thái " + curStatus + " (chưa được duyệt công khai)."
            ));
        }

        jdbcTemplate.update("UPDATE listings SET status = 'HIDDEN', updated_at = NOW() WHERE id = ?", id);
        return ResponseEntity.ok(ApiResponse.success(
                "Đã ẩn tin đăng khỏi sàn STU (hệ thống chỉ ẩn tin, không xóa vĩnh viễn dữ liệu)",
                Map.of("id", id, "status", "HIDDEN", "softHidden", true)
        ));
    }

    @PostMapping("/api/v1/listings/{id:[0-9]+}/submit-review")
    public ResponseEntity<ApiResponse<Map<String, Object>>> submitForReview(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id) {
        return updateStatus(principal, id, Map.of("status", "PENDING_APPROVAL"));
    }

    @GetMapping({"/api/v1/moderation/listings", "/api/v1/admin/listings"})
    @PreAuthorize("hasAnyRole('MODERATOR', 'ADMIN')")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getModerationListings(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String abnormalOnly) {

        StringBuilder sql = new StringBuilder("""
                SELECT l.*, c.name AS categoryName,
                       (CASE WHEN l.price >= 10000000 THEN 1 ELSE 0 END) AS isAbnormalPrice,
                       (SELECT image_url FROM listing_images WHERE listing_id = l.id ORDER BY display_order ASC LIMIT 1) AS primaryImageUrl
                FROM listings l
                LEFT JOIN categories c ON l.category_id = c.id
                WHERE 1=1
                """);
        List<Object> params = new ArrayList<>();
        if (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status)) {
            sql.append(" AND l.status = ? ");
            params.add(status.trim().toUpperCase(Locale.ROOT));
        }
        if ("true".equalsIgnoreCase(abnormalOnly) || "1".equals(abnormalOnly)) {
            sql.append(" AND l.price >= 10000000 ");
        }
        sql.append("""
                ORDER BY
                  CASE WHEN l.status = 'PENDING_APPROVAL' THEN 0
                       WHEN l.status = 'DRAFT' THEN 1
                       WHEN l.status = 'ACTIVE' THEN 2
                       ELSE 3 END ASC,
                  CASE WHEN l.price >= 10000000 THEN 0 ELSE 1 END ASC,
                  l.id DESC
                """);

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(sql.toString(), params.toArray());
        List<Map<String, Object>> enriched = rows.stream().map(ListingController::withCamelAliases).toList();
        enrichSellers(enriched, "seller_id");
        return ResponseEntity.ok(ApiResponse.success(enriched));
    }

    @PatchMapping({"/api/v1/moderation/listings/{id:[0-9]+}", "/api/v1/admin/listings/{id:[0-9]+}", "/api/v1/listings/{id:[0-9]+}/moderate"})
    @PreAuthorize("hasAnyRole('MODERATOR', 'ADMIN')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> moderateListing(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        if (id == null || id <= 0) return fail(400, "Mã tin đăng không hợp lệ");
        String status = body.get("status") != null ? body.get("status").toString().trim().toUpperCase(Locale.ROOT) : "";
        if (!Set.of("ACTIVE", "REJECTED", "HIDDEN", "PENDING_APPROVAL").contains(status)) {
            return fail(400, "Trạng thái kiểm duyệt tin đăng không hợp lệ");
        }
        String cleanReason = body.get("reason") != null ? body.get("reason").toString().trim() : "";
        if ("REJECTED".equals(status) && cleanReason.length() < 5) {
            return fail(400, "Vui lòng nhập lý do từ chối tin đăng (tối thiểu 5 ký tự) để gửi phản hồi cho sinh viên");
        }

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT seller_id, title, price, status FROM listings WHERE id = ?", id);
        if (rows.isEmpty()) return fail(404, "Không tìm thấy tin đăng");
        Map<String, Object> listing = rows.get(0);
        long sellerId = ((Number) listing.get("seller_id")).longValue();
        String title = String.valueOf(listing.get("title"));
        double price = ((Number) listing.get("price")).doubleValue();

        jdbcTemplate.update("UPDATE listings SET status = ?, updated_at = NOW() WHERE id = ?", status, id);

        String actionName = "ACTIVE".equals(status) ? "APPROVE_LISTING"
                : ("REJECTED".equals(status) ? "REJECT_LISTING" : "UPDATE_LISTING_STATUS");
        String actionDesc = "ACTIVE".equals(status)
                ? "Phê duyệt hiển thị tin đăng #" + id + ": \"" + title + "\" (" + fmtVnd(price) + " đ)"
                : "REJECTED".equals(status)
                ? "Từ chối tin đăng #" + id + ": \"" + title + "\" - Lý do: " + cleanReason
                : "Chuyển trạng thái tin đăng #" + id + " thành " + status + (!cleanReason.isEmpty() ? " - Lý do: " + cleanReason : "");

        internalClient.post(moderationServiceUrl + "/internal/moderation-logs", Map.of(
                "moderatorId", principal.getId(),
                "actionType", actionName,
                "targetType", "LISTING",
                "targetId", id,
                "reason", actionDesc
        ));
        recordAuditLog(principal, actionName, "LISTING", String.valueOf(id),
                principal.getFullName() + " (" + principal.getRole() + "): " + actionDesc);

        String notifTitle = "ACTIVE".equals(status) ? "Tin đăng của bạn đã được duyệt!"
                : "REJECTED".equals(status) ? "Tin đăng bị từ chối kiểm duyệt" : "Trạng thái tin đăng đã cập nhật";
        String notifBody = "ACTIVE".equals(status)
                ? "Tin đăng \"" + title + "\" đã được Ban Kiểm Duyệt STU duyệt và đang hiển thị công khai trên sàn."
                : "REJECTED".equals(status)
                ? "Tin đăng \"" + title + "\" đã bị từ chối kiểm duyệt. Lý do: " + cleanReason
                : "Tin đăng \"" + title + "\" vừa được cập nhật sang trạng thái " + status + (!cleanReason.isEmpty() ? ". Lý do: " + cleanReason : "");

        internalClient.post(interactionServiceUrl + "/internal/notifications", Map.of(
                "userId", sellerId,
                "title", notifTitle,
                "content", notifBody,
                "type", "REJECTED".equals(status) ? "WARNING" : "SYSTEM",
                "linkUrl", "/my-listings"
        ));

        return ResponseEntity.ok(ApiResponse.success("Cập nhật trạng thái kiểm duyệt tin thành công!",
                Map.of("id", id, "status", status)));
    }

    @PatchMapping("/api/v1/listings/{id:[0-9]+}/boost")
    @PreAuthorize("hasAnyRole('INTERNAL_SERVICE', 'ADMIN')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> boostListing(
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, Object> body) {
        int days = 7;
        if (body != null && body.get("durationDays") instanceof Number n) {
            days = Math.max(1, n.intValue());
        }
        jdbcTemplate.update("UPDATE listings SET is_boosted = 1, boosted_until = DATE_ADD(NOW(), INTERVAL ? DAY) WHERE id = ?", days, id);
        return ResponseEntity.ok(ApiResponse.success("Listing boosted successfully", Map.of("id", id, "durationDays", days)));
    }

    @PatchMapping("/api/v1/listings/{id:[0-9]+}/sold-sync")
    @PreAuthorize("hasAnyRole('INTERNAL_SERVICE', 'ADMIN')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> syncSoldStatus(@PathVariable Long id) {
        jdbcTemplate.update("UPDATE listings SET status = 'SOLD', updated_at = NOW() WHERE id = ?", id);
        return ResponseEntity.ok(ApiResponse.success("Listing marked as SOLD", Map.of("id", id, "status", "SOLD")));
    }

    private ResponseEntity<ApiResponse<Map<String, Object>>> checkVerifiedAndActive(UserPrincipal principal) {
        Map<String, Object> user = internalClient.getMap(identityServiceUrl + "/internal/users/" + principal.getId());
        if (user.isEmpty()) return null;
        String st = InternalServiceClient.toStr(user.get("status"));
        if (st != null && !"ACTIVE".equalsIgnoreCase(st)) {
            return fail(403, "Tài khoản của bạn đã bị khóa bởi Quản trị viên STU. Vui lòng liên hệ Ban quản trị!");
        }
        if (principal.isStaff()) return null;
        if (!isTruthy(user.get("isVerified"))) {
            return fail(403, "Tài khoản sinh viên chưa được xác minh thẻ SV STU! Vui lòng vào mục \"Xác minh SV\" để gửi thẻ sinh viên chờ Ban Kiểm Duyệt phê duyệt trước khi đăng tin hoặc giao dịch.");
        }
        return null;
    }

    private Map<String, Object> buildSellerStats(long sellerId) {
        Map<String, Object> lStats = jdbcTemplate.queryForMap(
                "SELECT COUNT(*) AS totalListings, COALESCE(SUM(CASE WHEN status = 'ACTIVE' THEN 1 ELSE 0 END), 0) AS activeListings FROM listings WHERE seller_id = ?",
                sellerId
        );
        Map<String, Object> txStats = internalClient.getMap(transactionServiceUrl + "/internal/transactions/user/" + sellerId + "/stats");
        Map<String, Object> revStats = internalClient.getMap(interactionServiceUrl + "/internal/reviews/user/" + sellerId + "/stats");

        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalListings", lStats.get("totalListings"));
        stats.put("activeListings", lStats.get("activeListings"));
        stats.put("completedTransactions", txStats.getOrDefault("completedTransactions", 0));
        Object val = txStats.getOrDefault("completedValue", 0);
        stats.put("completedValue", val);
        stats.put("totalTransactionValue", val);
        long revCount = revStats.get("reviewCount") instanceof Number n ? n.longValue() : 0L;
        stats.put("reviewCount", revCount);
        stats.put("avgRating", revCount > 0 ? revStats.get("avgRating") : null);
        return stats;
    }

    @SuppressWarnings("unchecked")
    private void enrichSellers(List<Map<String, Object>> rows, String sellerKey) {
        Set<Long> ids = new LinkedHashSet<>();
        for (Map<String, Object> r : rows) {
            Long sid = InternalServiceClient.toLong(r.get(sellerKey));
            if (sid != null) ids.add(sid);
        }
        if (ids.isEmpty()) return;
        Map<String, Object> byId = internalClient.getMap(
                identityServiceUrl + "/internal/users/batch?ids=" + InternalServiceClient.joinIds(ids));
        for (Map<String, Object> r : rows) {
            Object uObj = byId.get(String.valueOf(r.get(sellerKey)));
            if (uObj instanceof Map<?, ?> u) {
                r.put("sellerName", u.get("fullName"));
                r.put("sellerStudentCode", u.get("studentCode"));
            }
        }
    }

    private void recordAuditLog(UserPrincipal actor, String action, String targetType, String targetId, String details) {
        if (actor == null) return;
        internalClient.post(identityServiceUrl + "/internal/audit-logs", Map.of(
                "actorId", actor.getId(),
                "actorName", actor.getFullName() != null ? actor.getFullName() : "User",
                "actorRole", actor.getRole() != null ? actor.getRole() : "STUDENT",
                "action", action,
                "targetType", targetType,
                "targetId", targetId,
                "details", details
        ));
    }

    private static Map<String, Object> withCamelAliases(Map<String, Object> row) {
        Map<String, Object> m = new LinkedHashMap<>(row);
        putIfPresent(m, "seller_id", "sellerId");
        putIfPresent(m, "category_id", "categoryId");
        putIfPresent(m, "item_condition", "itemCondition");
        putIfPresent(m, "is_boosted", "isBoosted");
        putIfPresent(m, "boosted_until", "boostedUntil");
        putIfPresent(m, "view_count", "viewCount");
        putIfPresent(m, "location_notes", "locationNotes");
        putIfPresent(m, "created_at", "createdAt");
        putIfPresent(m, "updated_at", "updatedAt");
        return m;
    }

    private static void putIfPresent(Map<String, Object> m, String src, String dst) {
        if (m.containsKey(src) && !m.containsKey(dst)) {
            m.put(dst, m.get(src));
        }
    }

    private static String firstNonBlank(String... values) {
        for (String v : values) {
            if (v != null && !v.trim().isEmpty()) return v.trim();
        }
        return "";
    }

    private static Double parseDouble(Object o) {
        if (o == null) return null;
        if (o instanceof Number n) return n.doubleValue();
        try {
            return Double.parseDouble(o.toString().trim());
        } catch (Exception e) {
            return null;
        }
    }

    private static boolean isTruthy(Object o) {
        if (o == null) return false;
        if (o instanceof Boolean b) return b;
        if (o instanceof Number n) return n.intValue() != 0;
        String s = o.toString().trim().toLowerCase(Locale.ROOT);
        return "true".equals(s) || "1".equals(s);
    }

    private static String truncate(String s, int max) {
        return s.length() <= max ? s : s.substring(0, max);
    }

    private static String fmtVnd(double amount) {
        return NumberFormat.getNumberInstance(Locale.forLanguageTag("vi-VN")).format(Math.round(amount));
    }

    private static <T> ResponseEntity<ApiResponse<T>> fail(int status, String message) {
        return ResponseEntity.status(status).body(ApiResponse.<T>builder().success(false).code(status).message(message).build());
    }
}

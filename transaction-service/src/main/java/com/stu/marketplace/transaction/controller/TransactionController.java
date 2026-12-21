package com.stu.marketplace.transaction.controller;

import com.stu.marketplace.common.client.InternalServiceClient;
import com.stu.marketplace.common.dto.ApiResponse;
import com.stu.marketplace.common.util.StuCampusValidator;
import com.stu.marketplace.transaction.security.UserPrincipal;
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
import java.sql.PreparedStatement;
import java.sql.Statement;
import java.sql.Timestamp;
import java.text.NumberFormat;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.*;

@RestController
@RequiredArgsConstructor
public class TransactionController {

    private final JdbcTemplate jdbcTemplate;
    private final InternalServiceClient internalClient;

    @Value("${stu.services.identity-url:http://localhost:8081}")
    private String identityServiceUrl;

    @Value("${stu.services.listing-url:http://localhost:8082}")
    private String listingServiceUrl;

    @Value("${stu.services.interaction-url:http://localhost:8083}")
    private String interactionServiceUrl;

    @Value("${stu.services.moderation-url:http://localhost:8085}")
    private String moderationServiceUrl;

    @GetMapping({"/api/v1/transactions", "/api/v1/transactions/my-transactions"})
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getMyTransactions(
            @AuthenticationPrincipal UserPrincipal principal) {
        if (principal == null) return fail(401, "Chưa đăng nhập");
        long uid = principal.getId();

        List<Map<String, Object>> txs = jdbcTemplate.queryForList(
                "SELECT * FROM transactions WHERE buyer_id = ? OR seller_id = ? ORDER BY id DESC",
                uid, uid
        );
        if (txs.isEmpty()) return ResponseEntity.ok(ApiResponse.success(Collections.emptyList()));

        List<Long> reviewedTxIds = internalClient.getLongList(
                interactionServiceUrl + "/internal/reviews/reviewed-tx-ids?reviewerId=" + uid);
        Set<Long> reviewedSet = new HashSet<>(reviewedTxIds);

        List<Map<String, Object>> enriched = enrichTransactions(txs);
        for (Map<String, Object> t : enriched) {
            long buyerId = ((Number) t.get("buyer_id")).longValue();
            boolean isBuyer = buyerId == uid;
            String sellerName = InternalServiceClient.toStr(t.get("sellerName"));
            String sellerCode = InternalServiceClient.toStr(t.get("sellerStudentCode"));
            String buyerName = InternalServiceClient.toStr(t.get("buyerName"));
            String buyerCode = InternalServiceClient.toStr(t.get("buyerStudentCode"));

            String partnerName = isBuyer
                    ? (sellerName != null ? sellerName + " (" + (sellerCode != null ? sellerCode : "Người bán") + ")" : "Người bán STU")
                    : (buyerName != null ? buyerName + " (" + (buyerCode != null ? buyerCode : "Người mua") + ")" : "Người mua STU");

            t.put("isBuyer", isBuyer);
            t.put("partnerName", partnerName);
            t.put("hasReviewed", reviewedSet.contains(((Number) t.get("id")).longValue()));
        }

        return ResponseEntity.ok(ApiResponse.success(enriched));
    }

    @GetMapping("/api/v1/transactions/{id:[0-9]+}")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getTransactionById(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id) {
        if (principal == null) return fail(401, "Chưa đăng nhập");
        List<Map<String, Object>> rows = jdbcTemplate.queryForList("SELECT * FROM transactions WHERE id = ?", id);
        if (rows.isEmpty()) return fail(404, "Không tìm thấy giao dịch");
        Map<String, Object> tx = rows.get(0);
        long buyerId = ((Number) tx.get("buyer_id")).longValue();
        long sellerId = ((Number) tx.get("seller_id")).longValue();
        if (!principal.isStaff() && buyerId != principal.getId() && sellerId != principal.getId()) {
            return fail(403, "Bạn không có quyền xem giao dịch này");
        }
        return ResponseEntity.ok(ApiResponse.success(enrichTransactions(rows).get(0)));
    }

    @PostMapping("/api/v1/transactions")
    public ResponseEntity<ApiResponse<Map<String, Object>>> createTransaction(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody Map<String, Object> body) {
        if (principal == null) return fail(401, "Chưa đăng nhập");
        ResponseEntity<ApiResponse<Map<String, Object>>> guard = checkVerifiedAndActive(principal);
        if (guard != null) return guard;

        Long listingId = InternalServiceClient.toLong(body.get("listingId"));
        if (listingId == null || listingId <= 0) {
            return fail(400, "Thiếu thông tin sản phẩm cần hẹn gặp");
        }

        Map<String, Object> listing = internalClient.getMap(listingServiceUrl + "/internal/listings/" + listingId);
        if (listing.isEmpty() || listing.get("id") == null) {
            return fail(404, "Không tìm thấy sản phẩm");
        }
        Long sellerId = InternalServiceClient.toLong(listing.get("sellerId"));
        String listingStatus = InternalServiceClient.toStr(listing.get("status"));
        String listingTitle = InternalServiceClient.toStr(listing.get("title"));
        double listingPrice = listing.get("price") instanceof Number n ? n.doubleValue() : 0.0;

        if (Objects.equals(sellerId, principal.getId())) {
            return fail(400, "Bạn không thể tự tạo yêu cầu giao dịch cho tin đăng của chính mình");
        }
        if (!"ACTIVE".equalsIgnoreCase(listingStatus) && !"PUBLISHED".equalsIgnoreCase(listingStatus)) {
            return fail(400, "Sản phẩm này hiện không ở trạng thái sẵn sàng giao dịch");
        }

        String rawLoc = body.get("meetingLocation") != null ? body.get("meetingLocation").toString().trim() : "";
        String finalLocation = !rawLoc.isEmpty() ? rawLoc : "Sảnh A - Tòa nhà Trung tâm STU";
        if (!StuCampusValidator.isValidCampusLocation(finalLocation)) {
            return fail(400, "Địa điểm hẹn gặp bắt buộc phải nằm trong khuôn viên Trường ĐH Công nghệ Sài Gòn - STU (180 Cao Lỗ, Sảnh A/B/C, Thư viện, Căn tin, Xưởng thực hành...)");
        }

        double agreedPrice = listingPrice;
        if (body.get("agreedPrice") != null && !body.get("agreedPrice").toString().isBlank()) {
            try {
                agreedPrice = Double.parseDouble(body.get("agreedPrice").toString().trim());
            } catch (Exception e) {
                return fail(400, "Mức giá thỏa thuận không hợp lệ");
            }
        }
        if (Double.isNaN(agreedPrice) || agreedPrice < 0) {
            return fail(400, "Mức giá thỏa thuận không hợp lệ");
        }

        String rawType = body.get("transactionType") != null ? body.get("transactionType").toString().trim().toUpperCase(Locale.ROOT) : "BUY_SELL";
        String safeType = Set.of("BUY_SELL", "EXCHANGE", "GIVEAWAY").contains(rawType) ? rawType : "BUY_SELL";
        Timestamp meetingTs = parseMeetingTime(body.get("meetingTime"));

        String ms = String.valueOf(System.currentTimeMillis());
        String txCode = "TX-STU-" + ms.substring(ms.length() - 6);

        final double priceFinal = agreedPrice;
        KeyHolder kh = new GeneratedKeyHolder();
        jdbcTemplate.update(con -> {
            PreparedStatement ps = con.prepareStatement(
                    """
                    INSERT INTO transactions
                    (transaction_code, listing_id, buyer_id, seller_id, agreed_price, transaction_type, meeting_location, meeting_time, status)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'REQUESTED')
                    """,
                    Statement.RETURN_GENERATED_KEYS
            );
            ps.setString(1, txCode);
            ps.setLong(2, listingId);
            ps.setLong(3, principal.getId());
            ps.setLong(4, sellerId);
            ps.setBigDecimal(5, BigDecimal.valueOf(priceFinal));
            ps.setString(6, safeType);
            ps.setString(7, finalLocation);
            ps.setTimestamp(8, meetingTs);
            return ps;
        }, kh);
        long txId = kh.getKey().longValue();

        try {
            jdbcTemplate.update(
                    "INSERT INTO transaction_timeline (transaction_id, status, note, actor_id) VALUES (?, 'REQUESTED', ?, ?)",
                    txId, principal.getFullName() + " gửi đề nghị hẹn gặp tại " + finalLocation, principal.getId()
            );
        } catch (Exception ignored) {}

        internalClient.post(interactionServiceUrl + "/internal/notifications", Map.of(
                "userId", sellerId,
                "title", "Đề nghị hẹn gặp giao dịch mới tại STU",
                "content", principal.getFullName() + " muốn hẹn gặp cho món đồ \"" + listingTitle + "\" tại " + finalLocation + " (" + fmtVnd(agreedPrice) + " đ).",
                "type", "TRANSACTION",
                "linkUrl", "/transactions"
        ));

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.created("Đã gửi đề nghị hẹn gặp giao dịch tại STU!",
                        Map.of("id", txId, "transactionCode", txCode)));
    }

    @GetMapping("/api/v1/transactions/{id:[0-9]+}/timeline")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getTimeline(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id) {
        if (principal == null) return fail(401, "Chưa đăng nhập");

        List<Map<String, Object>> txRows = jdbcTemplate.queryForList(
                "SELECT buyer_id, seller_id FROM transactions WHERE id = ?", id);
        if (txRows.isEmpty()) return fail(404, "Không tìm thấy giao dịch");
        long buyerId = ((Number) txRows.get(0).get("buyer_id")).longValue();
        long sellerId = ((Number) txRows.get(0).get("seller_id")).longValue();
        if (!principal.isStaff() && buyerId != principal.getId() && sellerId != principal.getId()) {
            return fail(403, "Bạn không có quyền xem tiến trình giao dịch này");
        }

        List<Map<String, Object>> timeline = jdbcTemplate.queryForList(
                "SELECT id, transaction_id AS transactionId, status, note, actor_id AS actorId, created_at AS createdAt FROM transaction_timeline WHERE transaction_id = ? ORDER BY id ASC",
                id
        );
        Set<Long> actorIds = new LinkedHashSet<>();
        for (Map<String, Object> tl : timeline) {
            Long aid = InternalServiceClient.toLong(tl.get("actorId"));
            if (aid != null) actorIds.add(aid);
        }
        Map<String, Object> usersById = actorIds.isEmpty() ? Collections.emptyMap()
                : internalClient.getMap(identityServiceUrl + "/internal/users/batch?ids=" + InternalServiceClient.joinIds(actorIds));
        for (Map<String, Object> tl : timeline) {
            Object uObj = usersById.get(String.valueOf(tl.get("actorId")));
            if (uObj instanceof Map<?, ?> u) {
                tl.put("actorName", u.get("fullName"));
                tl.put("actorRole", u.get("role"));
            }
        }
        return ResponseEntity.ok(ApiResponse.success(timeline));
    }

    @PatchMapping("/api/v1/transactions/{id:[0-9]+}/status")
    public ResponseEntity<ApiResponse<Map<String, Object>>> updateStatus(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        if (principal == null) return fail(401, "Chưa đăng nhập");
        ResponseEntity<ApiResponse<Map<String, Object>>> guard = checkVerifiedAndActive(principal);
        if (guard != null) return guard;

        String status = body.get("status") != null ? body.get("status").toString().trim().toUpperCase(Locale.ROOT) : "";
        if (!Set.of("REQUESTED", "ACCEPTED", "CONFIRMED", "COMPLETED", "CANCELLED", "DISPUTED").contains(status)) {
            return fail(400, "Trạng thái giao dịch không hợp lệ");
        }

        List<Map<String, Object>> rows = jdbcTemplate.queryForList("SELECT * FROM transactions WHERE id = ?", id);
        if (rows.isEmpty()) return fail(404, "Không tìm thấy giao dịch");
        Map<String, Object> tx = rows.get(0);
        long buyerId = ((Number) tx.get("buyer_id")).longValue();
        long sellerId = ((Number) tx.get("seller_id")).longValue();
        long listingId = ((Number) tx.get("listing_id")).longValue();
        String txCode = String.valueOf(tx.get("transaction_code"));

        if (!principal.isStaff() && buyerId != principal.getId() && sellerId != principal.getId()) {
            return fail(403, "Bạn không có quyền cập nhật giao dịch này");
        }

        String cancelReason = body.get("cancelReason") != null ? body.get("cancelReason").toString().trim() : "";
        String note = body.get("note") != null ? body.get("note").toString().trim() : "";

        if ("CANCELLED".equals(status)) {
            String cr = !cancelReason.isEmpty() ? cancelReason : (!note.isEmpty() ? note : "Sinh viên hủy lịch hẹn");
            jdbcTemplate.update("UPDATE transactions SET status = ?, cancel_reason = ? WHERE id = ?", status, cr, id);
        } else {
            jdbcTemplate.update("UPDATE transactions SET status = ? WHERE id = ?", status, id);
        }

        // Sync listing status via Listing Service
        if ("ACCEPTED".equals(status) || "CONFIRMED".equals(status)) {
            internalClient.patch(listingServiceUrl + "/internal/listings/" + listingId + "/status-internal", Map.of("status", "TRADING"));
        } else if ("COMPLETED".equals(status)) {
            internalClient.patch(listingServiceUrl + "/internal/listings/" + listingId + "/status-internal", Map.of("status", "SOLD"));
        } else if ("CANCELLED".equals(status)) {
            internalClient.patch(listingServiceUrl + "/internal/listings/" + listingId + "/status-internal", Map.of("status", "ACTIVE"));
        }

        String defaultNote = switch (status) {
            case "ACCEPTED" -> principal.getFullName() + " đã đồng ý lịch hẹn gặp giao dịch tại STU";
            case "CONFIRMED" -> principal.getFullName() + " đã xác nhận sẵn sàng gặp trao đổi";
            case "COMPLETED" -> principal.getFullName() + " xác nhận đã hoàn tất trao đổi trực tiếp tại STU";
            case "CANCELLED" -> principal.getFullName() + " đã hủy giao dịch" + (!cancelReason.isEmpty() ? ": " + cancelReason : "");
            case "DISPUTED" -> principal.getFullName() + " đã đánh dấu tranh chấp cần Kiểm duyệt viên hỗ trợ";
            default -> "Cập nhật trạng thái " + status;
        };
        String timelineNote = !note.isEmpty() ? note : (!cancelReason.isEmpty() ? cancelReason : defaultNote);
        try {
            jdbcTemplate.update(
                    "INSERT INTO transaction_timeline (transaction_id, status, note, actor_id) VALUES (?, ?, ?, ?)",
                    id, status, timelineNote, principal.getId()
            );
        } catch (Exception ignored) {}

        Map<String, Object> listing = internalClient.getMap(listingServiceUrl + "/internal/listings/" + listingId);
        String listingTitle = listing.get("title") != null ? listing.get("title").toString() : ("#" + listingId);
        long counterpartId = principal.getId() == buyerId ? sellerId : buyerId;

        internalClient.post(interactionServiceUrl + "/internal/notifications", Map.of(
                "userId", counterpartId,
                "title", "Cập nhật giao dịch " + txCode,
                "content", defaultNote + " cho sản phẩm \"" + listingTitle + "\".",
                "type", "TRANSACTION",
                "linkUrl", "/transactions"
        ));

        return ResponseEntity.ok(ApiResponse.success("Cập nhật trạng thái giao dịch thành công!",
                Map.of("id", id, "status", status)));
    }

    @GetMapping("/api/v1/moderation/transactions")
    @PreAuthorize("hasAnyRole('MODERATOR', 'ADMIN')")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getModerationTransactions(
            @RequestParam(required = false) String status) {
        StringBuilder sql = new StringBuilder("SELECT * FROM transactions WHERE 1=1 ");
        List<Object> params = new ArrayList<>();
        if (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status)) {
            sql.append(" AND status = ? ");
            params.add(status.trim().toUpperCase(Locale.ROOT));
        }
        sql.append("""
                ORDER BY
                  CASE WHEN status = 'DISPUTED' THEN 0
                       WHEN status = 'REQUESTED' THEN 1
                       WHEN status = 'ACCEPTED' THEN 2
                       ELSE 3 END ASC, id DESC
                """);
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(sql.toString(), params.toArray());
        return ResponseEntity.ok(ApiResponse.success(enrichTransactions(rows)));
    }

    @PatchMapping("/api/v1/moderation/transactions/{id:[0-9]+}")
    @PreAuthorize("hasAnyRole('MODERATOR', 'ADMIN')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> moderateTransaction(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        String status = body.get("status") != null ? body.get("status").toString().trim().toUpperCase(Locale.ROOT) : "";
        if (!Set.of("ACCEPTED", "CONFIRMED", "COMPLETED", "CANCELLED", "DISPUTED").contains(status)) {
            return fail(400, "Trạng thái kiểm duyệt giao dịch không hợp lệ");
        }

        List<Map<String, Object>> rows = jdbcTemplate.queryForList("SELECT * FROM transactions WHERE id = ?", id);
        if (rows.isEmpty()) return fail(404, "Không tìm thấy giao dịch");
        Map<String, Object> tx = rows.get(0);
        long buyerId = ((Number) tx.get("buyer_id")).longValue();
        long sellerId = ((Number) tx.get("seller_id")).longValue();
        long listingId = ((Number) tx.get("listing_id")).longValue();
        String txCode = String.valueOf(tx.get("transaction_code"));

        String rawReason = body.get("reason") != null ? body.get("reason").toString().trim() : "";
        String finalReason = !rawReason.isEmpty() ? rawReason
                : ("Kiểm duyệt viên " + principal.getFullName() + " chuyển trạng thái sang " + status);

        if ("CANCELLED".equals(status)) {
            jdbcTemplate.update("UPDATE transactions SET status = ?, cancel_reason = ? WHERE id = ?", status, finalReason, id);
            internalClient.patch(listingServiceUrl + "/internal/listings/" + listingId + "/status-internal", Map.of("status", "ACTIVE"));
        } else {
            jdbcTemplate.update("UPDATE transactions SET status = ? WHERE id = ?", status, id);
            if ("COMPLETED".equals(status)) {
                internalClient.patch(listingServiceUrl + "/internal/listings/" + listingId + "/status-internal", Map.of("status", "SOLD"));
            }
        }

        jdbcTemplate.update(
                "INSERT INTO transaction_timeline (transaction_id, status, note, actor_id) VALUES (?, ?, ?, ?)",
                id, status, "[Kiểm duyệt STU] " + finalReason, principal.getId()
        );

        Map<String, Object> listing = internalClient.getMap(listingServiceUrl + "/internal/listings/" + listingId);
        String listingTitle = listing.get("title") != null ? listing.get("title").toString() : ("#" + listingId);

        for (long uid : new long[]{buyerId, sellerId}) {
            internalClient.post(interactionServiceUrl + "/internal/notifications", Map.of(
                    "userId", uid,
                    "title", "Ban Kiểm Duyệt STU cập nhật giao dịch " + txCode,
                    "content", "Giao dịch cho \"" + listingTitle + "\" được cập nhật trạng thái " + status + ". Lý do: " + finalReason,
                    "type", "TRANSACTION",
                    "linkUrl", "/transactions"
            ));
        }

        internalClient.post(moderationServiceUrl + "/internal/moderation-logs", Map.of(
                "moderatorId", principal.getId(),
                "actionType", "MODERATE_TRANSACTION_" + status,
                "targetType", "TRANSACTION",
                "targetId", id,
                "reason", finalReason
        ));
        internalClient.post(identityServiceUrl + "/internal/audit-logs", Map.of(
                "actorId", principal.getId(),
                "actorName", principal.getFullName(),
                "actorRole", principal.getRole(),
                "action", "MODERATE_TRANSACTION_" + status,
                "targetType", "TRANSACTION",
                "targetId", String.valueOf(id),
                "details", principal.getFullName() + " kiểm duyệt giao dịch " + txCode + " -> " + status + ": " + finalReason
        ));

        return ResponseEntity.ok(ApiResponse.success("Đã cập nhật kết quả kiểm duyệt giao dịch!",
                Map.of("id", id, "status", status)));
    }

    @GetMapping("/api/v1/transactions/campus-locations")
    public ResponseEntity<ApiResponse<List<Map<String, String>>>> getCampusLocations() {
        List<Map<String, String>> locations = List.of(
                Map.of("code", "LOBBY_A", "name", "Sảnh A - Tòa nhà Trung tâm STU", "address", "180 Cao Lỗ, Phường 4, Quận 8, TP.HCM"),
                Map.of("code", "CANTEEN_B", "name", "Căn tin trường STU (Khu B)", "address", "Khu B - 180 Cao Lỗ, Quận 8, TP.HCM"),
                Map.of("code", "LIBRARY_A3", "name", "Thư viện tầng 3 - Tòa nhà A", "address", "Tầng 3 Khu A - 180 Cao Lỗ, Quận 8, TP.HCM"),
                Map.of("code", "LAB_EE", "name", "Xưởng thực hành Điện - Điện tử STU", "address", "Khu Xưởng thực hành - 180 Cao Lỗ, Quận 8, TP.HCM"),
                Map.of("code", "COURTYARD", "name", "Bàn ghế đá Sân trường STU", "address", "Sân trường - 180 Cao Lỗ, Quận 8, TP.HCM"),
                Map.of("code", "MAIN_GATE", "name", "Cổng chính trường STU (180 Cao Lỗ)", "address", "180 Cao Lỗ, Phường 4, Quận 8, TP.HCM")
        );
        return ResponseEntity.ok(ApiResponse.success(locations));
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> enrichTransactions(List<Map<String, Object>> rows) {
        if (rows.isEmpty()) return Collections.emptyList();
        Set<Long> listingIds = new LinkedHashSet<>();
        Set<Long> userIds = new LinkedHashSet<>();
        for (Map<String, Object> r : rows) {
            Long lid = InternalServiceClient.toLong(r.get("listing_id"));
            Long bid = InternalServiceClient.toLong(r.get("buyer_id"));
            Long sid = InternalServiceClient.toLong(r.get("seller_id"));
            if (lid != null) listingIds.add(lid);
            if (bid != null) userIds.add(bid);
            if (sid != null) userIds.add(sid);
        }

        Map<String, Object> listingsById = listingIds.isEmpty() ? Collections.emptyMap()
                : internalClient.getMap(listingServiceUrl + "/internal/listings/batch?ids=" + InternalServiceClient.joinIds(listingIds));
        Map<String, Object> usersById = userIds.isEmpty() ? Collections.emptyMap()
                : internalClient.getMap(identityServiceUrl + "/internal/users/batch?ids=" + InternalServiceClient.joinIds(userIds));

        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> r : rows) {
            Map<String, Object> m = new LinkedHashMap<>(r);
            m.put("transactionCode", r.get("transaction_code"));
            m.put("listingId", r.get("listing_id"));
            m.put("buyerId", r.get("buyer_id"));
            m.put("sellerId", r.get("seller_id"));
            m.put("agreedPrice", r.get("agreed_price"));
            m.put("transactionType", r.get("transaction_type"));
            m.put("meetingLocation", r.get("meeting_location"));
            m.put("meetingTime", r.get("meeting_time"));
            m.put("cancelReason", r.get("cancel_reason"));
            m.put("createdAt", r.get("created_at"));
            m.put("updatedAt", r.get("updated_at"));

            Object lObj = listingsById.get(String.valueOf(r.get("listing_id")));
            if (lObj instanceof Map<?, ?> l) {
                m.put("listingTitle", l.get("title"));
                m.put("listingOriginalPrice", l.get("price"));
                m.put("listingStatus", l.get("status"));
                m.put("listingImage", l.get("primaryImageUrl"));
            }
            Object bObj = usersById.get(String.valueOf(r.get("buyer_id")));
            if (bObj instanceof Map<?, ?> b) {
                m.put("buyerName", b.get("fullName"));
                m.put("buyerStudentCode", b.get("studentCode"));
                m.put("buyerEmail", b.get("email"));
            }
            Object sObj = usersById.get(String.valueOf(r.get("seller_id")));
            if (sObj instanceof Map<?, ?> s) {
                m.put("sellerName", s.get("fullName"));
                m.put("sellerStudentCode", s.get("studentCode"));
                m.put("sellerEmail", s.get("email"));
            }
            out.add(m);
        }
        return out;
    }

    private ResponseEntity<ApiResponse<Map<String, Object>>> checkVerifiedAndActive(UserPrincipal principal) {
        Map<String, Object> user = internalClient.getMap(identityServiceUrl + "/internal/users/" + principal.getId());
        if (user.isEmpty()) return null;
        String st = InternalServiceClient.toStr(user.get("status"));
        if (st != null && !"ACTIVE".equalsIgnoreCase(st)) {
            return fail(403, "Tài khoản của bạn đã bị khóa bởi Quản trị viên STU. Vui lòng liên hệ Ban quản trị!");
        }
        if (principal.isStaff()) return null;
        Object v = user.get("isVerified");
        boolean verified = (v instanceof Boolean b && b) || (v instanceof Number n && n.intValue() != 0) || "true".equalsIgnoreCase(String.valueOf(v));
        if (!verified) {
            return fail(403, "Tài khoản sinh viên chưa được xác minh thẻ SV STU! Vui lòng vào mục \"Xác minh SV\" để gửi thẻ sinh viên chờ Ban Kiểm Duyệt phê duyệt trước khi đăng tin hoặc giao dịch.");
        }
        return null;
    }

    private static Timestamp parseMeetingTime(Object raw) {
        if (raw == null || raw.toString().isBlank()) {
            return Timestamp.from(Instant.now().plusSeconds(86400));
        }
        String s = raw.toString().trim();
        try {
            return Timestamp.from(OffsetDateTime.parse(s).toInstant());
        } catch (Exception ignored) {}
        try {
            return Timestamp.from(Instant.parse(s));
        } catch (Exception ignored) {}
        try {
            return Timestamp.valueOf(LocalDateTime.parse(s));
        } catch (Exception ignored) {}
        try {
            return Timestamp.valueOf(s.replace('T', ' ').substring(0, Math.min(19, s.length())));
        } catch (Exception ignored) {}
        return Timestamp.from(Instant.now().plusSeconds(86400));
    }

    private static String fmtVnd(double amount) {
        return NumberFormat.getNumberInstance(Locale.forLanguageTag("vi-VN")).format(Math.round(amount));
    }

    private static <T> ResponseEntity<ApiResponse<T>> fail(int status, String message) {
        return ResponseEntity.status(status).body(ApiResponse.<T>builder().success(false).code(status).message(message).build());
    }
}

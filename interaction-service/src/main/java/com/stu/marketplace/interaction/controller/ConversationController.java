package com.stu.marketplace.interaction.controller;

import com.stu.marketplace.common.client.InternalServiceClient;
import com.stu.marketplace.common.dto.ApiResponse;
import com.stu.marketplace.interaction.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;

@RestController
@RequestMapping("/api/v1/conversations")
@RequiredArgsConstructor
public class ConversationController {

    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm").withZone(ZoneId.systemDefault());

    private final JdbcTemplate jdbcTemplate;
    private final InternalServiceClient internalClient;

    @Value("${stu.services.identity-url:http://localhost:8081}")
    private String identityServiceUrl;

    @Value("${stu.services.listing-url:http://localhost:8082}")
    private String listingServiceUrl;

    @SuppressWarnings("unchecked")
    @GetMapping({"", "/my-conversations"})
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getMyConversations(@AuthenticationPrincipal UserPrincipal principal) {
        if (principal == null) return fail(401, "Chưa đăng nhập");
        long uid = principal.getId();

        List<Map<String, Object>> convs = jdbcTemplate.queryForList(
                """
                SELECT c.id, c.listing_id AS listingId, c.buyer_id AS buyerId, c.seller_id AS sellerId,
                       c.last_message_at AS lastMessageAt, c.created_at AS createdAt,
                       (SELECT content FROM messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) AS lastMessage,
                       (SELECT created_at FROM messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) AS lastMessageTime
                FROM conversations c
                WHERE c.buyer_id = ? OR c.seller_id = ?
                ORDER BY c.last_message_at DESC, c.id DESC
                """,
                uid, uid
        );
        if (convs.isEmpty()) return ResponseEntity.ok(ApiResponse.success(Collections.emptyList()));

        Set<Long> listingIds = new LinkedHashSet<>();
        Set<Long> userIds = new LinkedHashSet<>();
        for (Map<String, Object> c : convs) {
            Long lid = InternalServiceClient.toLong(c.get("listingId"));
            Long bid = InternalServiceClient.toLong(c.get("buyerId"));
            Long sid = InternalServiceClient.toLong(c.get("sellerId"));
            if (lid != null) listingIds.add(lid);
            if (bid != null) userIds.add(bid);
            if (sid != null) userIds.add(sid);
        }

        Map<String, Object> listingsById = listingIds.isEmpty() ? Collections.emptyMap()
                : internalClient.getMap(listingServiceUrl + "/internal/listings/batch?ids=" + InternalServiceClient.joinIds(listingIds));
        Map<String, Object> usersById = userIds.isEmpty() ? Collections.emptyMap()
                : internalClient.getMap(identityServiceUrl + "/internal/users/batch?ids=" + InternalServiceClient.joinIds(userIds));

        List<Map<String, Object>> formatted = new ArrayList<>();
        for (Map<String, Object> c : convs) {
            Map<String, Object> row = new LinkedHashMap<>(c);
            long buyerId = ((Number) c.get("buyerId")).longValue();
            boolean isBuyer = buyerId == uid;

            Object lObj = listingsById.get(String.valueOf(c.get("listingId")));
            if (lObj instanceof Map<?, ?> l) {
                row.put("listingTitle", l.get("title"));
                row.put("listingPrice", l.get("price"));
                row.put("listingImage", l.get("primaryImageUrl"));
            }

            Map<?, ?> buyerMap = usersById.get(String.valueOf(c.get("buyerId"))) instanceof Map<?, ?> m ? m : Collections.emptyMap();
            Map<?, ?> sellerMap = usersById.get(String.valueOf(c.get("sellerId"))) instanceof Map<?, ?> m ? m : Collections.emptyMap();

            String buyerName = InternalServiceClient.toStr(buyerMap.get("fullName"));
            String buyerCode = InternalServiceClient.toStr(buyerMap.get("studentCode"));
            String sellerName = InternalServiceClient.toStr(sellerMap.get("fullName"));
            String sellerCode = InternalServiceClient.toStr(sellerMap.get("studentCode"));

            row.put("buyerName", buyerName);
            row.put("buyerStudentCode", buyerCode);
            row.put("sellerName", sellerName);
            row.put("sellerStudentCode", sellerCode);

            String rawPartner = isBuyer ? sellerName : buyerName;
            String partnerRole = isBuyer ? "Người bán" : "Người mua";
            String partnerCode = isBuyer ? sellerCode : buyerCode;
            String fallbackName = isBuyer ? "Người bán STU" : "Người mua STU";

            row.put("isBuyer", isBuyer);
            row.put("partnerName", rawPartner != null && !rawPartner.isBlank() ? (rawPartner + " (" + partnerRole + ")") : fallbackName);
            row.put("rawPartnerName", rawPartner != null && !rawPartner.isBlank() ? rawPartner : fallbackName);
            row.put("partnerRole", partnerRole);
            row.put("partnerCode", partnerCode);
            row.put("initial", makeInitial(rawPartner));
            row.put("time", formatTime(c.get("lastMessageTime"), "Mới tạo"));
            formatted.add(row);
        }

        return ResponseEntity.ok(ApiResponse.success(formatted));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<Map<String, Object>>> createOrGetConversation(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody Map<String, Object> body) {
        if (principal == null) return fail(401, "Chưa đăng nhập");
        ResponseEntity<ApiResponse<Map<String, Object>>> guard = checkVerifiedAndActive(principal);
        if (guard != null) return guard;

        Long listingId = InternalServiceClient.toLong(body.get("listingId"));
        if (listingId == null || listingId <= 0) {
            return fail(400, "Vui lòng cung cấp mã sản phẩm (listingId)");
        }

        Map<String, Object> listing = internalClient.getMap(listingServiceUrl + "/internal/listings/" + listingId);
        if (listing.isEmpty() || listing.get("id") == null) {
            return fail(404, "Sản phẩm không tồn tại trên sàn STU");
        }
        long buyerId = principal.getId();
        Long sellerId = InternalServiceClient.toLong(listing.get("sellerId"));
        if (sellerId == null) return fail(404, "Không tìm thấy thông tin người bán");

        if (buyerId == sellerId) {
            return fail(400, "Bạn không thể tự nhắn tin cho sản phẩm do chính bạn đăng bán");
        }

        List<Map<String, Object>> existing = jdbcTemplate.queryForList(
                "SELECT id FROM conversations WHERE listing_id = ? AND buyer_id = ? AND seller_id = ?",
                listingId, buyerId, sellerId
        );
        long convId;
        if (!existing.isEmpty()) {
            convId = ((Number) existing.get(0).get("id")).longValue();
        } else {
            KeyHolder kh = new GeneratedKeyHolder();
            jdbcTemplate.update(con -> {
                PreparedStatement ps = con.prepareStatement(
                        "INSERT INTO conversations (listing_id, buyer_id, seller_id, last_message_at) VALUES (?, ?, ?, NOW())",
                        Statement.RETURN_GENERATED_KEYS
                );
                ps.setLong(1, listingId);
                ps.setLong(2, buyerId);
                ps.setLong(3, sellerId);
                return ps;
            }, kh);
            convId = kh.getKey().longValue();
        }

        Map<String, Object> seller = internalClient.getMap(identityServiceUrl + "/internal/users/" + sellerId);
        String sellerName = InternalServiceClient.toStr(seller.get("fullName"));

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("id", convId);
        data.put("listingId", listingId);
        data.put("buyerId", buyerId);
        data.put("sellerId", sellerId);
        data.put("listingTitle", listing.get("title"));
        data.put("listingPrice", listing.get("price"));
        data.put("listingImage", listing.get("primaryImageUrl"));
        data.put("partnerName", (sellerName != null ? sellerName : "Người bán STU") + " (Người bán)");
        data.put("isBuyer", true);
        return ResponseEntity.ok(ApiResponse.success("Khởi tạo cuộc trò chuyện thành công", data));
    }

    @GetMapping("/{id}/messages")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getMessages(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id) {
        if (principal == null) return fail(401, "Chưa đăng nhập");

        List<Map<String, Object>> convs = jdbcTemplate.queryForList(
                "SELECT buyer_id, seller_id FROM conversations WHERE id = ?", id);
        if (convs.isEmpty()) return fail(404, "Hội thoại không tồn tại");
        long buyerId = ((Number) convs.get(0).get("buyer_id")).longValue();
        long sellerId = ((Number) convs.get(0).get("seller_id")).longValue();
        if (buyerId != principal.getId() && sellerId != principal.getId()) {
            return fail(403, "Bạn không có quyền truy cập hội thoại này");
        }

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT id, conversation_id, sender_id, message_type, content AS text, created_at FROM messages WHERE conversation_id = ? ORDER BY id ASC",
                id
        );

        Set<Long> senderIds = new LinkedHashSet<>();
        for (Map<String, Object> r : rows) {
            Long sid = InternalServiceClient.toLong(r.get("sender_id"));
            if (sid != null) senderIds.add(sid);
        }
        Map<String, Object> usersById = senderIds.isEmpty() ? Collections.emptyMap()
                : internalClient.getMap(identityServiceUrl + "/internal/users/batch?ids=" + InternalServiceClient.joinIds(senderIds));

        List<Map<String, Object>> mapped = new ArrayList<>();
        for (Map<String, Object> m : rows) {
            long senderId = ((Number) m.get("sender_id")).longValue();
            String senderName = null;
            Object uObj = usersById.get(String.valueOf(senderId));
            if (uObj instanceof Map<?, ?> u) senderName = InternalServiceClient.toStr(u.get("fullName"));

            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", m.get("id"));
            item.put("senderId", senderId);
            item.put("sender", senderId == principal.getId() ? "me" : "them");
            item.put("senderName", senderName);
            item.put("messageType", m.get("message_type") != null ? m.get("message_type") : "TEXT");
            item.put("text", m.get("text"));
            item.put("time", formatTime(m.get("created_at"), ""));
            item.put("createdAt", m.get("created_at"));
            mapped.add(item);
        }
        return ResponseEntity.ok(ApiResponse.success(mapped));
    }

    @PostMapping("/{id}/messages")
    public ResponseEntity<ApiResponse<Map<String, Object>>> sendMessage(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        if (principal == null) return fail(401, "Chưa đăng nhập");
        ResponseEntity<ApiResponse<Map<String, Object>>> guard = checkVerifiedAndActive(principal);
        if (guard != null) return guard;

        String trimmed = body.get("content") != null ? body.get("content").toString().trim() : "";
        if (trimmed.isEmpty()) return fail(400, "Nội dung tin nhắn không được để trống");

        String rawType = body.get("messageType") != null ? body.get("messageType").toString().trim().toUpperCase(Locale.ROOT) : "TEXT";
        String safeType = Set.of("TEXT", "IMAGE", "LOCATION").contains(rawType) ? rawType : "TEXT";

        List<Map<String, Object>> convs = jdbcTemplate.queryForList(
                "SELECT id, listing_id, buyer_id, seller_id FROM conversations WHERE id = ?", id);
        if (convs.isEmpty()) return fail(404, "Hội thoại không tồn tại");
        long buyerId = ((Number) convs.get(0).get("buyer_id")).longValue();
        long sellerId = ((Number) convs.get(0).get("seller_id")).longValue();
        if (buyerId != principal.getId() && sellerId != principal.getId()) {
            return fail(403, "Bạn không có quyền gửi tin nhắn trong hội thoại này");
        }

        KeyHolder kh = new GeneratedKeyHolder();
        jdbcTemplate.update(con -> {
            PreparedStatement ps = con.prepareStatement(
                    "INSERT INTO messages (conversation_id, sender_id, message_type, content) VALUES (?, ?, ?, ?)",
                    Statement.RETURN_GENERATED_KEYS
            );
            ps.setLong(1, id);
            ps.setLong(2, principal.getId());
            ps.setString(3, safeType);
            ps.setString(4, trimmed);
            return ps;
        }, kh);
        long msgId = kh.getKey().longValue();

        jdbcTemplate.update("UPDATE conversations SET last_message_at = NOW() WHERE id = ?", id);

        long recipientId = buyerId == principal.getId() ? sellerId : buyerId;
        String preview = "IMAGE".equals(safeType) ? "[Hình ảnh đính kèm]" : (trimmed.length() > 80 ? trimmed.substring(0, 80) : trimmed);
        try {
            jdbcTemplate.update(
                    "INSERT INTO notifications (user_id, title, content, type, link_url) VALUES (?, 'Tin nhắn trao đổi mới từ bạn học', ?, 'MESSAGE', '/messages')",
                    recipientId, principal.getFullName() + " đã gửi tin nhắn: \"" + preview + "\""
            );
        } catch (Exception ignored) {}

        Instant now = Instant.now();
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("id", msgId);
        data.put("conversationId", id);
        data.put("senderId", principal.getId());
        data.put("sender", "me");
        data.put("senderName", principal.getFullName());
        data.put("messageType", safeType);
        data.put("text", trimmed);
        data.put("time", TIME_FMT.format(now));
        data.put("createdAt", now.toString());
        return ResponseEntity.ok(ApiResponse.success("Gửi tin nhắn thành công", data));
    }

    @DeleteMapping("/{id}/messages")
    public ResponseEntity<ApiResponse<Map<String, Object>>> clearMessages(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id) {
        if (principal == null) return fail(401, "Chưa đăng nhập");
        List<Map<String, Object>> convs = jdbcTemplate.queryForList(
                "SELECT buyer_id, seller_id FROM conversations WHERE id = ?", id);
        if (convs.isEmpty()) return fail(404, "Hội thoại không tồn tại");
        long buyerId = ((Number) convs.get(0).get("buyer_id")).longValue();
        long sellerId = ((Number) convs.get(0).get("seller_id")).longValue();
        if (buyerId != principal.getId() && sellerId != principal.getId()) {
            return fail(403, "Bạn không có quyền xóa lịch sử hội thoại này");
        }
        jdbcTemplate.update("DELETE FROM messages WHERE conversation_id = ?", id);
        return ResponseEntity.ok(ApiResponse.success("Đã xóa lịch sử tin nhắn trong cuộc trò chuyện này",
                Map.of("conversationId", id)));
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

    private static String makeInitial(String name) {
        String s = (name == null || name.isBlank()) ? "SV" : name.trim();
        String[] parts = s.split("\\s+");
        String last = parts[parts.length - 1];
        return last.substring(0, Math.min(2, last.length())).toUpperCase(Locale.ROOT);
    }

    private static String formatTime(Object tsObj, String def) {
        if (tsObj == null) return def;
        if (tsObj instanceof Timestamp ts) return TIME_FMT.format(ts.toInstant());
        if (tsObj instanceof java.util.Date d) return TIME_FMT.format(d.toInstant());
        return def;
    }

    private static <T> ResponseEntity<ApiResponse<T>> fail(int status, String message) {
        return ResponseEntity.status(status).body(ApiResponse.<T>builder().success(false).code(status).message(message).build());
    }
}

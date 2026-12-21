package com.stu.marketplace.billing.controller;

import com.stu.marketplace.billing.security.UserPrincipal;
import com.stu.marketplace.common.client.InternalServiceClient;
import com.stu.marketplace.common.dto.ApiResponse;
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

import java.math.BigDecimal;
import java.sql.PreparedStatement;
import java.sql.Statement;
import java.text.NumberFormat;
import java.util.*;

@RestController
@RequiredArgsConstructor
public class FeePackageController {

    private final JdbcTemplate jdbcTemplate;
    private final InternalServiceClient internalClient;

    @Value("${stu.services.identity-url:http://localhost:8081}")
    private String identityServiceUrl;

    @Value("${stu.services.listing-url:http://localhost:8082}")
    private String listingServiceUrl;

    @Value("${stu.services.interaction-url:http://localhost:8083}")
    private String interactionServiceUrl;

    @GetMapping("/api/v1/billing/packages")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getActivePackages() {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT * FROM fee_packages WHERE is_active = 1 ORDER BY price ASC");
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> r : rows) {
            Map<String, Object> m = new LinkedHashMap<>(r);
            m.put("packageCode", r.get("package_code"));
            m.put("durationDays", r.get("duration_days"));
            m.put("isActive", r.get("is_active"));
            m.put("createdAt", r.get("created_at"));
            out.add(m);
        }
        return ResponseEntity.ok(ApiResponse.success(out));
    }

    @PostMapping("/api/v1/billing/boost")
    public ResponseEntity<ApiResponse<Map<String, Object>>> boostListing(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody Map<String, Object> body) {
        if (principal == null) return fail(401, "Chưa đăng nhập");
        ResponseEntity<ApiResponse<Map<String, Object>>> guard = checkVerifiedAndActive(principal);
        if (guard != null) return guard;

        Long listingId = InternalServiceClient.toLong(body.get("listingId"));
        if (listingId == null || listingId <= 0) {
            return fail(400, "Vui lòng chọn tin đăng cần đẩy nổi bật");
        }
        Long packageId = InternalServiceClient.toLong(body.get("packageId"));
        if (packageId == null || packageId <= 0) packageId = 3L;

        Map<String, Object> listing = internalClient.getMap(listingServiceUrl + "/internal/listings/" + listingId);
        if (listing.isEmpty() || listing.get("id") == null) {
            return fail(404, "Không tìm thấy tin đăng cần đẩy nổi bật");
        }
        Long sellerId = InternalServiceClient.toLong(listing.get("sellerId"));
        if (!Objects.equals(sellerId, principal.getId()) && !principal.isAdmin()) {
            return fail(403, "Bạn chỉ có thể mua gói đẩy tin cho bài đăng của chính mình");
        }
        String listingTitle = InternalServiceClient.toStr(listing.get("title"));

        List<Map<String, Object>> pkgRows = jdbcTemplate.queryForList(
                "SELECT id, package_code, name, price, duration_days FROM fee_packages WHERE id = ? AND is_active = 1",
                packageId
        );
        if (pkgRows.isEmpty()) {
            return fail(404, "Gói dịch vụ không tồn tại hoặc đã ngừng áp dụng");
        }
        Map<String, Object> pkg = pkgRows.get(0);
        int durationDays = Math.max(1, pkg.get("duration_days") instanceof Number n ? n.intValue() : 7);
        double amount = pkg.get("price") instanceof Number n ? n.doubleValue() : 0.0;
        String pkgName = String.valueOf(pkg.get("name"));

        String ms = String.valueOf(System.currentTimeMillis());
        String invCode = "INV-STU-" + ms.substring(ms.length() - 6);

        final long pkgIdFinal = ((Number) pkg.get("id")).longValue();
        KeyHolder kh = new GeneratedKeyHolder();
        jdbcTemplate.update(con -> {
            PreparedStatement ps = con.prepareStatement(
                    "INSERT INTO invoices (invoice_code, user_id, listing_id, package_id, amount, status, paid_at) VALUES (?, ?, ?, ?, ?, 'PAID', NOW())",
                    Statement.RETURN_GENERATED_KEYS
            );
            ps.setString(1, invCode);
            ps.setLong(2, principal.getId());
            ps.setLong(3, listingId);
            ps.setLong(4, pkgIdFinal);
            ps.setBigDecimal(5, BigDecimal.valueOf(amount));
            return ps;
        }, kh);
        long invoiceId = kh.getKey().longValue();

        // Record VietQR / Bank Transfer transaction in payment_transactions
        try {
            jdbcTemplate.update(
                    "INSERT INTO payment_transactions (invoice_id, gateway_provider, gateway_txn_ref, gateway_response_code, amount, status) VALUES (?, 'BANK_TRANSFER', ?, '00', ?, 'SUCCESS')",
                    invoiceId, "VIETQR-" + invCode + "-" + ms.substring(ms.length() - 4), BigDecimal.valueOf(amount)
            );
        } catch (Exception ignored) {}

        // Activate boost on Listing Service
        internalClient.patch(listingServiceUrl + "/internal/listings/" + listingId + "/boost-internal",
                Map.of("durationDays", durationDays));

        internalClient.post(interactionServiceUrl + "/internal/notifications", Map.of(
                "userId", principal.getId(),
                "title", "Kích hoạt gói Đẩy tin nổi bật STU",
                "content", "Hóa đơn " + invCode + ": Gói \"" + pkgName + "\" (" + fmtVnd(amount) + " đ / " + durationDays + " ngày) cho tin \"" + listingTitle + "\" đã được kích hoạt.",
                "type", "SYSTEM",
                "linkUrl", "/my-listings"
        ));

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("invoiceCode", invCode);
        data.put("listingId", listingId);
        data.put("packageName", pkgName);
        data.put("amount", amount);
        data.put("durationDays", durationDays);
        return ResponseEntity.ok(ApiResponse.success("Kích hoạt gói đẩy tin nổi bật thành công!", data));
    }

    @GetMapping("/api/v1/admin/billing/packages")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getAdminPackages() {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT p.id, p.package_code AS packageCode, p.name, p.description,
                       p.price, p.duration_days AS durationDays, p.is_active AS isActive, p.created_at AS createdAt,
                       (SELECT COUNT(*) FROM invoices i WHERE i.package_id = p.id AND i.status = 'PAID') AS totalPurchases,
                       (SELECT COALESCE(SUM(i.amount), 0) FROM invoices i WHERE i.package_id = p.id AND i.status = 'PAID') AS totalRevenue
                FROM fee_packages p
                ORDER BY p.price ASC
                """
        );
        return ResponseEntity.ok(ApiResponse.success(rows));
    }

    @PostMapping("/api/v1/admin/billing/packages")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> createAdminPackage(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody Map<String, Object> body) {
        String cleanCode = body.get("packageCode") != null ? body.get("packageCode").toString().trim().toUpperCase(Locale.ROOT) : "";
        String cleanName = body.get("name") != null ? body.get("name").toString().trim() : "";
        String cleanDesc = body.get("description") != null ? body.get("description").toString().trim() : "";
        Double numPrice = parseDouble(body.get("price"));
        Integer numDays = parseExactInt(body.get("durationDays"));
        int activeInt = body.get("isActive") == null || parseBool(body.get("isActive")) ? 1 : 0;

        if (!cleanCode.matches("^[A-Z0-9_-]{3,40}$")) {
            return fail(400, "Mã gói phí phải dài 3–40 ký tự, chỉ gồm chữ in hoa, số, gạch dưới (_) hoặc gạch ngang (-)");
        }
        if (cleanName.length() < 2 || cleanName.length() > 100) {
            return fail(400, "Tên gói phí phải dài từ 2 đến 100 ký tự");
        }
        if (numPrice == null || Double.isNaN(numPrice) || numPrice < 0 || numPrice > 50_000_000) {
            return fail(400, "Giá niêm yết phải là số không âm và không vượt quá 50.000.000 VNĐ");
        }
        if (numDays == null || numDays < 1 || numDays > 365) {
            return fail(400, "Thời hạn hiệu lực của gói phải từ 1 đến 365 ngày");
        }

        try {
            KeyHolder kh = new GeneratedKeyHolder();
            jdbcTemplate.update(con -> {
                PreparedStatement ps = con.prepareStatement(
                        "INSERT INTO fee_packages (package_code, name, description, price, duration_days, is_active) VALUES (?, ?, ?, ?, ?, ?)",
                        Statement.RETURN_GENERATED_KEYS
                );
                ps.setString(1, cleanCode);
                ps.setString(2, cleanName);
                ps.setString(3, cleanDesc);
                ps.setBigDecimal(4, BigDecimal.valueOf(numPrice));
                ps.setInt(5, numDays);
                ps.setInt(6, activeInt);
                return ps;
            }, kh);
            long newId = kh.getKey().longValue();

            recordAuditLog(principal, "ADD_BILLING_PACKAGE", "BILLING", String.valueOf(newId),
                    "Tạo gói phí niêm yết mới: \"" + cleanName + "\" (" + cleanCode + ") - " + fmtVnd(numPrice) + " VNĐ / " + numDays + " ngày");

            Map<String, Object> data = new LinkedHashMap<>();
            data.put("id", newId);
            data.put("packageCode", cleanCode);
            data.put("name", cleanName);
            data.put("price", numPrice);
            data.put("durationDays", numDays);
            return ResponseEntity.status(HttpStatus.CREATED)
                    .body(ApiResponse.created("Thêm gói phí niêm yết thành công!", data));
        } catch (DuplicateKeyException ex) {
            return fail(409, "Mã gói phí \"" + cleanCode + "\" đã tồn tại trên hệ thống, vui lòng chọn mã khác");
        }
    }

    @PutMapping("/api/v1/admin/billing/packages/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> updateAdminPackage(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        if (id == null || id <= 0) return fail(400, "Mã gói phí không hợp lệ");
        List<Map<String, Object>> existing = jdbcTemplate.queryForList("SELECT id, package_code FROM fee_packages WHERE id = ?", id);
        if (existing.isEmpty()) return fail(404, "Không tìm thấy gói phí cần cập nhật");

        String cleanName = body.get("name") != null ? body.get("name").toString().trim() : "";
        String cleanDesc = body.get("description") != null ? body.get("description").toString().trim() : "";
        Double numPrice = parseDouble(body.get("price"));
        Integer numDays = parseExactInt(body.get("durationDays"));
        int activeInt = parseBool(body.get("isActive")) ? 1 : 0;

        if (cleanName.length() < 2 || cleanName.length() > 100) {
            return fail(400, "Tên gói phí phải dài từ 2 đến 100 ký tự");
        }
        if (numPrice == null || Double.isNaN(numPrice) || numPrice < 0 || numPrice > 50_000_000) {
            return fail(400, "Giá niêm yết phải là số không âm và không vượt quá 50.000.000 VNĐ");
        }
        if (numDays == null || numDays < 1 || numDays > 365) {
            return fail(400, "Thời hạn hiệu lực của gói phải từ 1 đến 365 ngày");
        }

        jdbcTemplate.update(
                "UPDATE fee_packages SET name = ?, description = ?, price = ?, duration_days = ?, is_active = ? WHERE id = ?",
                cleanName, cleanDesc, BigDecimal.valueOf(numPrice), numDays, activeInt, id
        );

        recordAuditLog(principal, "UPDATE_BILLING_PACKAGE", "BILLING", String.valueOf(id),
                "Cập nhật cấu hình gói phí #" + id + " (\"" + cleanName + "\") - " + fmtVnd(numPrice) + " VNĐ / " + numDays + " ngày");

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("id", id);
        data.put("name", cleanName);
        data.put("price", numPrice);
        data.put("durationDays", numDays);
        data.put("isActive", activeInt);
        return ResponseEntity.ok(ApiResponse.success("Cập nhật gói phí thành công!", data));
    }

    @DeleteMapping("/api/v1/admin/billing/packages/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> deleteAdminPackage(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id) {
        if (id == null || id <= 0) return fail(400, "Mã gói phí không hợp lệ");
        List<Map<String, Object>> existing = jdbcTemplate.queryForList("SELECT id, name, package_code FROM fee_packages WHERE id = ?", id);
        if (existing.isEmpty()) return fail(404, "Không tìm thấy gói phí cần xóa");
        String pkgName = String.valueOf(existing.get(0).get("name"));
        String pkgCode = String.valueOf(existing.get(0).get("package_code"));

        Long invCount = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM invoices WHERE package_id = ?", Long.class, id);
        if (invCount != null && invCount > 0) {
            jdbcTemplate.update("UPDATE fee_packages SET is_active = 0 WHERE id = ?", id);
            recordAuditLog(principal, "UPDATE_BILLING_PACKAGE", "BILLING", String.valueOf(id),
                    "Tạm dừng gói phí #" + id + " (\"" + pkgName + "\") thay vì xóa cứng vì đã có " + invCount + " hóa đơn thanh toán tham chiếu.");
            return ResponseEntity.ok(ApiResponse.success(
                    "Gói phí đã có " + invCount + " hóa đơn phát sinh. Hệ thống đã chuyển sang trạng thái Tạm dừng để bảo toàn sổ kế toán.",
                    Map.of("id", id, "isActive", 0, "softDisabled", true)
            ));
        }

        jdbcTemplate.update("DELETE FROM fee_packages WHERE id = ?", id);
        recordAuditLog(principal, "DELETE_BILLING_PACKAGE", "BILLING", String.valueOf(id),
                "Xóa gói phí #" + id + " (\"" + pkgName + "\" - " + pkgCode + ")");
        return ResponseEntity.ok(ApiResponse.success("Đã xóa gói phí thành công!", Map.of("id", id)));
    }

    @GetMapping("/api/v1/admin/billing/invoices")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getAdminInvoices() {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT i.id, i.invoice_code AS invoiceCode, i.user_id AS userId,
                       i.listing_id AS listingId, i.package_id AS packageId,
                       p.name AS packageName, p.package_code AS packageCode,
                       i.amount, i.status, i.created_at AS createdAt, i.paid_at AS paidAt
                FROM invoices i
                LEFT JOIN fee_packages p ON p.id = i.package_id
                ORDER BY i.created_at DESC, i.id DESC
                """
        );
        if (!rows.isEmpty()) {
            Set<Long> userIds = new LinkedHashSet<>();
            Set<Long> listingIds = new LinkedHashSet<>();
            for (Map<String, Object> r : rows) {
                Long uid = InternalServiceClient.toLong(r.get("userId"));
                Long lid = InternalServiceClient.toLong(r.get("listingId"));
                if (uid != null) userIds.add(uid);
                if (lid != null) listingIds.add(lid);
            }
            Map<String, Object> usersById = userIds.isEmpty() ? Collections.emptyMap()
                    : internalClient.getMap(identityServiceUrl + "/internal/users/batch?ids=" + InternalServiceClient.joinIds(userIds));
            Map<String, Object> listingsById = listingIds.isEmpty() ? Collections.emptyMap()
                    : internalClient.getMap(listingServiceUrl + "/internal/listings/batch?ids=" + InternalServiceClient.joinIds(listingIds));

            for (Map<String, Object> r : rows) {
                Object uObj = usersById.get(String.valueOf(r.get("userId")));
                if (uObj instanceof Map<?, ?> u) {
                    r.put("userName", u.get("fullName"));
                    r.put("studentCode", u.get("studentCode"));
                }
                Object lObj = listingsById.get(String.valueOf(r.get("listingId")));
                if (lObj instanceof Map<?, ?> l) {
                    r.put("listingTitle", l.get("title"));
                }
            }
        }
        return ResponseEntity.ok(ApiResponse.success(rows));
    }

    private ResponseEntity<ApiResponse<Map<String, Object>>> checkVerifiedAndActive(UserPrincipal principal) {
        Map<String, Object> user = internalClient.getMap(identityServiceUrl + "/internal/users/" + principal.getId());
        if (user.isEmpty()) return null;
        String st = InternalServiceClient.toStr(user.get("status"));
        if (st != null && !"ACTIVE".equalsIgnoreCase(st)) {
            return fail(403, "Tài khoản của bạn đã bị khóa bởi Quản trị viên STU. Vui lòng liên hệ Ban quản trị!");
        }
        if (principal.isStaff()) return null;
        if (!parseBool(user.get("isVerified"))) {
            return fail(403, "Tài khoản sinh viên chưa được xác minh thẻ SV STU! Vui lòng vào mục \"Xác minh SV\" để gửi thẻ sinh viên chờ Ban Kiểm Duyệt phê duyệt trước khi đăng tin hoặc giao dịch.");
        }
        return null;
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

    private static Double parseDouble(Object o) {
        if (o == null) return null;
        if (o instanceof Number n) return n.doubleValue();
        try {
            return Double.parseDouble(o.toString().trim());
        } catch (Exception e) {
            return null;
        }
    }

    private static Integer parseExactInt(Object o) {
        if (o == null) return null;
        if (o instanceof Integer i) return i;
        if (o instanceof Long l) return l.intValue();
        try {
            double d = Double.parseDouble(o.toString().trim());
            if (Double.isNaN(d) || d != Math.floor(d)) return null;
            return (int) d;
        } catch (Exception e) {
            return null;
        }
    }

    private static boolean parseBool(Object o) {
        if (o == null) return false;
        if (o instanceof Boolean b) return b;
        if (o instanceof Number n) return n.intValue() != 0;
        String s = o.toString().trim().toLowerCase(Locale.ROOT);
        return "true".equals(s) || "1".equals(s);
    }

    private static String fmtVnd(double amount) {
        return NumberFormat.getNumberInstance(Locale.forLanguageTag("vi-VN")).format(Math.round(amount));
    }

    private static <T> ResponseEntity<ApiResponse<T>> fail(int status, String message) {
        return ResponseEntity.status(status).body(ApiResponse.<T>builder().success(false).code(status).message(message).build());
    }
}

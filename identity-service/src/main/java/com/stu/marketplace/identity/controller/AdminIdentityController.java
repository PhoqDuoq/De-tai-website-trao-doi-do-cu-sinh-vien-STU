package com.stu.marketplace.identity.controller;

import com.stu.marketplace.common.client.InternalServiceClient;
import com.stu.marketplace.common.dto.ApiResponse;
import com.stu.marketplace.identity.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/v1/admin")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class AdminIdentityController {

    private final JdbcTemplate jdbcTemplate;
    private final InternalServiceClient internalClient;

    @Value("${stu.services.listing-url:http://localhost:8082}")
    private String listingServiceUrl;

    @Value("${stu.services.interaction-url:http://localhost:8083}")
    private String interactionServiceUrl;

    @Value("${stu.services.transaction-url:http://localhost:8084}")
    private String transactionServiceUrl;

    @Value("${stu.services.billing-url:http://localhost:8086}")
    private String billingServiceUrl;

    @GetMapping("/users")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getAllUsers() {
        List<Map<String, Object>> users = jdbcTemplate.queryForList(
                """
                SELECT u.id, u.student_id AS studentId, u.email, u.full_name AS fullName,
                       u.phone_number AS phone, u.role, u.status, u.created_at AS createdAt,
                       (SELECT v.status FROM user_verifications v WHERE v.user_id = u.id ORDER BY v.id DESC LIMIT 1) AS verificationStatus
                FROM users u
                ORDER BY u.id ASC
                """
        );
        return ResponseEntity.ok(ApiResponse.success(users));
    }

    @PatchMapping("/users/{id}/status")
    public ResponseEntity<ApiResponse<Map<String, Object>>> updateUserStatusOrRole(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        if (id == null || id <= 0) return fail(400, "Mã tài khoản người dùng không hợp lệ");

        String status = body.get("status") != null ? body.get("status").toString().trim().toUpperCase() : null;
        String role = body.get("role") != null ? body.get("role").toString().trim().toUpperCase() : null;
        if (status != null && status.isEmpty()) status = null;
        if (role != null && role.isEmpty()) role = null;

        if (status == null && role == null) {
            return fail(400, "Vui lòng cung cấp trạng thái hoặc vai trò cần cập nhật");
        }
        Set<String> allowedStatuses = Set.of("ACTIVE", "LOCKED", "BANNED", "SUSPENDED");
        Set<String> allowedRoles = Set.of("STUDENT", "MODERATOR", "ADMIN");
        if (status != null && !allowedStatuses.contains(status)) {
            return fail(400, "Trạng thái tài khoản không hợp lệ (ACTIVE, LOCKED, BANNED, SUSPENDED)");
        }
        if (role != null && !allowedRoles.contains(role)) {
            return fail(400, "Vai trò phân quyền không hợp lệ (STUDENT, MODERATOR, ADMIN)");
        }

        List<Map<String, Object>> targetRows = jdbcTemplate.queryForList(
                "SELECT id, full_name AS fullName, email, role, status FROM users WHERE id = ?", id);
        if (targetRows.isEmpty()) {
            return fail(404, "Không tìm thấy tài khoản người dùng trên hệ thống STU");
        }
        Map<String, Object> target = targetRows.get(0);
        String curRole = String.valueOf(target.get("role"));
        String curStatus = String.valueOf(target.get("status"));
        String targetName = String.valueOf(target.get("fullName"));

        if (id.equals(principal.getId())) {
            if (status != null && !"ACTIVE".equals(status)) {
                return fail(403, "Bạn không thể tự khóa tài khoản Quản trị viên của chính mình!");
            }
            if (role != null && !"ADMIN".equals(role)) {
                return fail(403, "Bạn không thể tự hạ vai trò Quản trị viên của chính mình!");
            }
        }

        boolean losingAdminPower = "ADMIN".equals(curRole) && ((status != null && !"ACTIVE".equals(status)) || (role != null && !"ADMIN".equals(role)));
        if (losingAdminPower) {
            Long otherAdmins = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM users WHERE role = 'ADMIN' AND status = 'ACTIVE' AND id <> ?", Long.class, id);
            if (otherAdmins == null || otherAdmins == 0) {
                return fail(400, "Hệ thống bắt buộc phải duy trì tối thiểu 01 Quản trị viên (ADMIN) đang hoạt động!");
            }
        }

        if (status != null) {
            jdbcTemplate.update("UPDATE users SET status = ? WHERE id = ?", status, id);
            if ("LOCKED".equals(status) || "BANNED".equals(status) || "SUSPENDED".equals(status)) {
                internalClient.patch(listingServiceUrl + "/internal/listings/seller/" + id + "/visibility", Map.of("action", "HIDE"));
                internalClient.post(interactionServiceUrl + "/internal/notifications", Map.of(
                        "userId", id,
                        "title", "Tài khoản của bạn đã bị KHÓA",
                        "content", "Quản trị viên đã khóa tài khoản của bạn do vi phạm quy chế STU. Toàn bộ tin đăng đã bị ẩn và quyền giao dịch bị đình chỉ.",
                        "type", "SYSTEM",
                        "linkUrl", "/profile"
                ));
                writeAuditLog(principal, "LOCK_USER", "USER", String.valueOf(id),
                        "Khóa tài khoản người dùng #" + id + " (" + targetName + ") và tự động ẩn toàn bộ tin đăng đang hoạt động.");
            } else if ("ACTIVE".equals(status)) {
                internalClient.patch(listingServiceUrl + "/internal/listings/seller/" + id + "/visibility", Map.of("action", "RESTORE"));
                internalClient.post(interactionServiceUrl + "/internal/notifications", Map.of(
                        "userId", id,
                        "title", "Tài khoản đã được MỞ KHÓA",
                        "content", "Quản trị viên đã kích hoạt lại tài khoản của bạn. Bạn có thể tiếp tục sử dụng đầy đủ chức năng của Sàn.",
                        "type", "SYSTEM",
                        "linkUrl", "/"
                ));
                writeAuditLog(principal, "UNLOCK_USER", "USER", String.valueOf(id),
                        "Mở khóa tài khoản người dùng #" + id + " (" + targetName + ") và khôi phục các tin đăng đã ẩn.");
            }
        }

        if (role != null) {
            jdbcTemplate.update("UPDATE users SET role = ? WHERE id = ?", role, id);
            writeAuditLog(principal, "CHANGE_ROLE", "USER", String.valueOf(id),
                    "Cập nhật vai trò người dùng #" + id + " (" + targetName + ") từ " + curRole + " thành " + role);
        }

        String msg = "LOCKED".equals(status)
                ? "Đã khóa tài khoản thành công! Toàn bộ tin đăng của người dùng đã bị ẩn và quyền truy cập bị đình chỉ."
                : "Cập nhật tài khoản người dùng thành công!";

        Map<String, Object> resData = new LinkedHashMap<>();
        resData.put("id", id);
        resData.put("status", status != null ? status : curStatus);
        resData.put("role", role != null ? role : curRole);
        return ResponseEntity.ok(ApiResponse.success(msg, resData));
    }

    @GetMapping("/logs")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getAuditLogs() {
        List<Map<String, Object>> logs = jdbcTemplate.queryForList(
                """
                SELECT id, actor_id AS actorId, actor_name AS actorName, actor_role AS actorRole,
                       action, target_type AS targetType, target_id AS targetId,
                       details, ip_address AS ipAddress, created_at AS createdAt
                FROM audit_logs
                ORDER BY id DESC
                LIMIT 200
                """
        );
        return ResponseEntity.ok(ApiResponse.success(logs));
    }

    @GetMapping("/analytics")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getBasicAnalytics() {
        Long totalUsers = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM users", Long.class);
        Map<String, Object> lStats = internalClient.getMap(listingServiceUrl + "/internal/listings/stats");
        Map<String, Object> tStats = internalClient.getMap(transactionServiceUrl + "/internal/transactions/stats");
        Map<String, Object> bStats = internalClient.getMap(billingServiceUrl + "/internal/billing/stats");

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("totalUsers", totalUsers != null ? totalUsers : 0L);
        data.put("totalListings", lStats.getOrDefault("totalListings", 0));
        data.put("totalTransactions", tStats.getOrDefault("totalTransactions", 0));
        data.put("totalRevenue", bStats.getOrDefault("totalRevenue", 0));
        return ResponseEntity.ok(ApiResponse.success(data));
    }

    @SuppressWarnings("unchecked")
    @GetMapping("/analytics/details")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getDetailedAnalytics() {
        Map<String, Object> usersKpi = jdbcTemplate.queryForMap(
                """
                SELECT COUNT(*) AS totalUsers,
                       COALESCE(SUM(CASE WHEN role = 'STUDENT' THEN 1 ELSE 0 END), 0) AS studentCount,
                       COALESCE(SUM(CASE WHEN role = 'MODERATOR' THEN 1 ELSE 0 END), 0) AS modCount,
                       COALESCE(SUM(CASE WHEN role = 'ADMIN' THEN 1 ELSE 0 END), 0) AS adminCount,
                       COALESCE(SUM(CASE WHEN status IN ('LOCKED','BANNED') THEN 1 ELSE 0 END), 0) AS lockedCount
                FROM users
                """
        );
        Map<String, Object> verifsKpi = jdbcTemplate.queryForMap(
                """
                SELECT COALESCE(SUM(CASE WHEN status IN ('VERIFIED','APPROVED') THEN 1 ELSE 0 END), 0) AS verifiedCount,
                       COALESCE(SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END), 0) AS pendingCount,
                       COALESCE(SUM(CASE WHEN status = 'REJECTED' THEN 1 ELSE 0 END), 0) AS rejectedCount
                FROM user_verifications
                """
        );

        Map<String, Object> listingFull = internalClient.getMap(listingServiceUrl + "/internal/listings/stats");
        Map<String, Object> txFull = internalClient.getMap(transactionServiceUrl + "/internal/transactions/stats");
        Map<String, Object> billingFull = internalClient.getMap(billingServiceUrl + "/internal/billing/stats");

        // Enrich top sellers with fullName & studentCode from local stu_identity_db
        List<Map<String, Object>> rawTop = listingFull.get("topSellers") instanceof List<?> list
                ? (List<Map<String, Object>>) list : Collections.emptyList();
        List<Map<String, Object>> topSellers = new ArrayList<>();
        for (Map<String, Object> ts : rawTop) {
            Long sid = InternalServiceClient.toLong(ts.get("sellerId"));
            if (sid == null) continue;
            List<Map<String, Object>> uRows = jdbcTemplate.queryForList(
                    "SELECT id, full_name AS fullName, student_id AS studentCode FROM users WHERE id = ?", sid);
            if (!uRows.isEmpty()) {
                Map<String, Object> item = new LinkedHashMap<>(uRows.get(0));
                item.put("listingCount", ts.get("listingCount"));
                topSellers.add(item);
            }
        }

        Map<String, Object> listingsKpi = new LinkedHashMap<>();
        listingsKpi.put("totalListings", listingFull.getOrDefault("totalListings", 0));
        listingsKpi.put("activeListings", listingFull.getOrDefault("activeListings", 0));
        listingsKpi.put("pendingListings", listingFull.getOrDefault("pendingListings", 0));
        listingsKpi.put("soldListings", listingFull.getOrDefault("soldListings", 0));
        listingsKpi.put("hiddenListings", listingFull.getOrDefault("hiddenListings", 0));
        listingsKpi.put("boostedListings", listingFull.getOrDefault("boostedListings", 0));

        Map<String, Object> kpis = new LinkedHashMap<>();
        kpis.put("users", usersKpi);
        kpis.put("verifications", verifsKpi);
        kpis.put("listings", listingsKpi);
        kpis.put("transactions", txFull);
        kpis.put("billing", billingFull);

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("kpis", kpis);
        data.put("categories", listingFull.getOrDefault("categories", Collections.emptyList()));
        data.put("locations", listingFull.getOrDefault("locations", Collections.emptyList()));
        data.put("topSellers", topSellers);

        return ResponseEntity.ok(ApiResponse.success(data));
    }

    private void writeAuditLog(UserPrincipal actor, String action, String targetType, String targetId, String details) {
        try {
            jdbcTemplate.update(
                    "INSERT INTO audit_logs (actor_id, actor_name, actor_role, action, target_type, target_id, details, ip_address) VALUES (?, ?, ?, ?, ?, ?, ?, '127.0.0.1')",
                    actor.getId(), actor.getFullName(), actor.getRole(), action, targetType, targetId, details
            );
        } catch (Exception ignored) {}
    }

    private static <T> ResponseEntity<ApiResponse<T>> fail(int status, String message) {
        return ResponseEntity.status(status).body(ApiResponse.<T>builder().success(false).code(status).message(message).build());
    }
}

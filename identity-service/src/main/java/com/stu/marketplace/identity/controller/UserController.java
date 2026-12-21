package com.stu.marketplace.identity.controller;

import com.stu.marketplace.common.client.InternalServiceClient;
import com.stu.marketplace.common.dto.ApiResponse;
import com.stu.marketplace.identity.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/v1/users")
@RequiredArgsConstructor
public class UserController {

    private final JdbcTemplate jdbcTemplate;
    private final InternalServiceClient internalClient;

    @Value("${stu.services.listing-url:http://localhost:8082}")
    private String listingServiceUrl;

    @Value("${stu.services.interaction-url:http://localhost:8083}")
    private String interactionServiceUrl;

    @Value("${stu.services.transaction-url:http://localhost:8084}")
    private String transactionServiceUrl;

    @GetMapping("/me")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getMe(@AuthenticationPrincipal UserPrincipal principal) {
        if (principal == null) return fail(401, "Chưa đăng nhập");
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT u.id, u.student_id, u.email, u.full_name, u.phone_number, u.avatar_url,
                       u.faculty, u.student_class, u.bio, u.role, u.status, u.created_at,
                       (SELECT v.status FROM user_verifications v WHERE v.user_id = u.id ORDER BY v.id DESC LIMIT 1) AS verification_status
                FROM users u
                WHERE u.id = ? LIMIT 1
                """,
                principal.getId()
        );
        if (rows.isEmpty()) return fail(404, "Người dùng không tồn tại");

        Map<String, Object> u = rows.get(0);
        long uid = ((Number) u.get("id")).longValue();
        String role = u.get("role") != null ? u.get("role").toString() : "STUDENT";
        String verif = u.get("verification_status") != null ? u.get("verification_status").toString() : ("STUDENT".equals(role) ? "UNVERIFIED" : "VERIFIED");

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("id", uid);
        data.put("studentCode", u.get("student_id"));
        data.put("email", u.get("email"));
        data.put("fullName", u.get("full_name"));
        data.put("phone", u.get("phone_number"));
        data.put("avatarUrl", u.get("avatar_url"));
        data.put("faculty", u.get("faculty") != null ? u.get("faculty") : "Công nghệ Thông tin");
        data.put("studentClass", u.get("student_class") != null ? u.get("student_class") : "D22_TH01");
        data.put("bio", u.get("bio") != null ? u.get("bio") : "");
        data.put("role", role);
        data.put("roles", List.of(role));
        data.put("status", u.get("status"));
        data.put("verificationStatus", verif);
        data.put("createdAt", u.get("created_at"));
        data.put("stats", fetchUserStats(uid));

        return ResponseEntity.ok(ApiResponse.success(data));
    }

    @PutMapping("/me")
    public ResponseEntity<ApiResponse<Map<String, Object>>> updateMe(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody Map<String, Object> body) {
        if (principal == null) return fail(401, "Chưa đăng nhập");

        String fullName = body.get("fullName") != null ? body.get("fullName").toString() : null;
        String phone = body.containsKey("phone") ? (body.get("phone") != null ? body.get("phone").toString() : "") : null;
        String faculty = body.get("faculty") != null ? body.get("faculty").toString() : null;
        String studentClass = body.get("studentClass") != null ? body.get("studentClass").toString() : null;
        String bio = body.containsKey("bio") ? (body.get("bio") != null ? body.get("bio").toString() : "") : null;
        String avatarUrl = body.get("avatarUrl") != null ? body.get("avatarUrl").toString() : null;

        jdbcTemplate.update(
                """
                UPDATE users
                SET full_name = COALESCE(?, full_name),
                    phone_number = COALESCE(?, phone_number),
                    faculty = COALESCE(?, faculty),
                    student_class = COALESCE(?, student_class),
                    bio = COALESCE(?, bio),
                    avatar_url = COALESCE(?, avatar_url)
                WHERE id = ?
                """,
                fullName, phone, faculty, studentClass, bio, avatarUrl, principal.getId()
        );

        Map<String, Object> resData = new LinkedHashMap<>();
        resData.put("fullName", fullName);
        resData.put("phone", phone);
        resData.put("faculty", faculty);
        resData.put("studentClass", studentClass);
        resData.put("bio", bio);
        resData.put("avatarUrl", avatarUrl);
        return ResponseEntity.ok(ApiResponse.success("Cập nhật hồ sơ sinh viên thành công!", resData));
    }

    @GetMapping("/{id}/public")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getPublicProfile(@PathVariable Long id) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT u.id, u.student_id, u.full_name, u.avatar_url, u.faculty, u.student_class, u.bio, u.role, u.status, u.created_at,
                       (SELECT v.status FROM user_verifications v WHERE v.user_id = u.id ORDER BY v.id DESC LIMIT 1) AS verification_status
                FROM users u
                WHERE u.id = ? LIMIT 1
                """,
                id
        );
        if (rows.isEmpty()) return fail(404, "Không tìm thấy thông tin sinh viên STU");

        Map<String, Object> u = rows.get(0);
        String role = u.get("role") != null ? u.get("role").toString() : "STUDENT";
        String verif = u.get("verification_status") != null ? u.get("verification_status").toString() : ("STUDENT".equals(role) ? "UNVERIFIED" : "VERIFIED");

        Map<String, Object> profile = new LinkedHashMap<>();
        profile.put("id", ((Number) u.get("id")).longValue());
        profile.put("studentCode", u.get("student_id"));
        profile.put("fullName", u.get("full_name"));
        profile.put("avatarUrl", u.get("avatar_url"));
        profile.put("faculty", u.get("faculty") != null ? u.get("faculty") : "Công nghệ Thông tin");
        profile.put("studentClass", u.get("student_class") != null ? u.get("student_class") : "");
        profile.put("bio", u.get("bio") != null ? u.get("bio") : "Sinh viên Trường Đại học Công nghệ Sài Gòn (STU).");
        profile.put("status", u.get("status"));
        profile.put("verificationStatus", verif);
        profile.put("createdAt", u.get("created_at"));

        Map<String, Object> stats = fetchUserStats(id);
        List<Map<String, Object>> listings = internalClient.getList(listingServiceUrl + "/internal/listings/seller/" + id);
        List<Map<String, Object>> reviews = internalClient.getList(interactionServiceUrl + "/internal/reviews/user/" + id);

        Map<String, Object> data = new LinkedHashMap<>(profile);
        data.put("profile", profile);
        data.put("stats", stats);
        data.put("listings", listings);
        data.put("reviews", reviews);

        return ResponseEntity.ok(ApiResponse.success(data));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getById(@PathVariable Long id) {
        return getPublicProfile(id);
    }

    private Map<String, Object> fetchUserStats(long userId) {
        Map<String, Object> listingStats = internalClient.getMap(listingServiceUrl + "/internal/listings/seller/" + userId + "/stats");
        Map<String, Object> txStats = internalClient.getMap(transactionServiceUrl + "/internal/transactions/user/" + userId + "/stats");
        Map<String, Object> revStats = internalClient.getMap(interactionServiceUrl + "/internal/reviews/user/" + userId + "/stats");

        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalListings", num(listingStats.get("totalListings")));
        stats.put("activeListings", num(listingStats.get("activeListings")));
        stats.put("completedTransactions", num(txStats.get("completedTransactions")));
        double completedVal = dbl(txStats.get("completedValue"));
        stats.put("completedValue", completedVal);
        stats.put("totalTransactionValue", completedVal);
        long revCount = num(revStats.get("reviewCount"));
        stats.put("reviewCount", revCount);
        stats.put("avgRating", revCount > 0 ? revStats.get("avgRating") : null);
        return stats;
    }

    private static long num(Object o) {
        return o instanceof Number n ? n.longValue() : 0L;
    }

    private static double dbl(Object o) {
        return o instanceof Number n ? n.doubleValue() : 0.0;
    }

    private static <T> ResponseEntity<ApiResponse<T>> fail(int status, String message) {
        return ResponseEntity.status(status).body(ApiResponse.<T>builder().success(false).code(status).message(message).build());
    }
}

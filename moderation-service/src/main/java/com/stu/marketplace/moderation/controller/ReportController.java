package com.stu.marketplace.moderation.controller;

import com.stu.marketplace.common.client.InternalServiceClient;
import com.stu.marketplace.common.dto.ApiResponse;
import com.stu.marketplace.moderation.security.UserPrincipal;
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

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;
import java.util.regex.Pattern;

@RestController
@RequiredArgsConstructor
public class ReportController {

    private static final Pattern EVIDENCE_URL_PATTERN = Pattern.compile("^(https?://|/api/v1/uploads/)", Pattern.CASE_INSENSITIVE);

    private final JdbcTemplate jdbcTemplate;
    private final InternalServiceClient internalClient;

    @Value("${stu.services.identity-url:http://localhost:8081}")
    private String identityServiceUrl;

    @Value("${stu.services.listing-url:http://localhost:8082}")
    private String listingServiceUrl;

    @Value("${stu.services.interaction-url:http://localhost:8083}")
    private String interactionServiceUrl;

    @PostMapping("/api/v1/reports")
    public ResponseEntity<ApiResponse<Map<String, Object>>> submitReport(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody Map<String, Object> body) {
        if (principal == null) return fail(401, "Chưa đăng nhập");

        String cleanTargetType = body.get("targetType") != null ? body.get("targetType").toString().trim().toUpperCase(Locale.ROOT) : "LISTING";
        Long numTargetId = InternalServiceClient.toLong(body.get("targetId"));
        String reason = body.get("reason") != null ? body.get("reason").toString().trim().toUpperCase(Locale.ROOT) : "SPAM";
        String cleanDetails = body.get("details") != null ? body.get("details").toString().trim() : "";

        if (!Set.of("LISTING", "USER", "COMMENT", "MESSAGE").contains(cleanTargetType)) {
            return fail(400, "Loại đối tượng báo cáo không hợp lệ");
        }
        if (numTargetId == null || numTargetId <= 0) {
            return fail(400, "Mã đối tượng cần báo cáo vi phạm không hợp lệ");
        }
        if (cleanDetails.length() < 10 || cleanDetails.length() > 2000) {
            return fail(400, "Vui lòng mô tả chi tiết bằng chứng vi phạm (tối thiểu 10 ký tự, tối đa 2000 ký tự)");
        }
        if (!Set.of("SPAM", "PROHIBITED_GOODS", "FRAUD_SCAM", "OFFENSIVE_CONTENT", "INAPPROPRIATE_BEHAVIOR", "OTHER").contains(reason)) {
            return fail(400, "Lý do báo cáo vi phạm không hợp lệ");
        }

        String cleanEvidenceUrl = null;
        if (body.get("evidenceImageUrl") != null && !body.get("evidenceImageUrl").toString().trim().isEmpty()) {
            String candidate = body.get("evidenceImageUrl").toString().trim();
            if (candidate.length() > 500 || !EVIDENCE_URL_PATTERN.matcher(candidate).find()) {
                return fail(400, "Đường dẫn ảnh bằng chứng không hợp lệ! Vui lòng tải ảnh từ thiết bị hoặc cung cấp URL http(s) tối đa 500 ký tự.");
            }
            cleanEvidenceUrl = candidate;
        }

        if ("USER".equals(cleanTargetType)) {
            if (Objects.equals(numTargetId, principal.getId())) {
                return fail(400, "Bạn không thể tự báo cáo tài khoản của chính mình (CANNOT_REPORT_SELF)");
            }
            Map<String, Object> targetUser = internalClient.getMap(identityServiceUrl + "/internal/users/" + numTargetId);
            if (targetUser.isEmpty() || targetUser.get("id") == null) {
                return fail(404, "Không tìm thấy tài khoản sinh viên cần báo cáo");
            }
        } else if ("LISTING".equals(cleanTargetType)) {
            Map<String, Object> listing = internalClient.getMap(listingServiceUrl + "/internal/listings/" + numTargetId);
            if (listing.isEmpty() || listing.get("id") == null) {
                return fail(404, "Không tìm thấy tin đăng cần báo cáo");
            }
            Long sellerId = InternalServiceClient.toLong(listing.get("sellerId"));
            if (Objects.equals(sellerId, principal.getId())) {
                return fail(400, "Bạn không thể tự báo cáo tin đăng của chính mình (CANNOT_REPORT_SELF)");
            }
        }

        List<Map<String, Object>> dup = jdbcTemplate.queryForList(
                "SELECT id FROM reports WHERE reporter_id = ? AND target_type = ? AND target_id = ? AND status IN ('PENDING', 'INVESTIGATING') LIMIT 1",
                principal.getId(), cleanTargetType, numTargetId
        );
        if (!dup.isEmpty()) {
            return fail(409, "Bạn đã gửi báo cáo vi phạm cho đối tượng này và hồ sơ đang chờ Ban Kiểm Duyệt STU xử lý!");
        }

        final String evidenceFinal = cleanEvidenceUrl;
        KeyHolder kh = new GeneratedKeyHolder();
        jdbcTemplate.update(con -> {
            PreparedStatement ps = con.prepareStatement(
                    "INSERT INTO reports (reporter_id, target_type, target_id, reason, details, evidence_image_url, status) VALUES (?, ?, ?, ?, ?, ?, 'PENDING')",
                    Statement.RETURN_GENERATED_KEYS
            );
            ps.setLong(1, principal.getId());
            ps.setString(2, cleanTargetType);
            ps.setLong(3, numTargetId);
            ps.setString(4, reason);
            ps.setString(5, cleanDetails);
            ps.setString(6, evidenceFinal);
            return ps;
        }, kh);
        long reportId = kh.getKey().longValue();

        List<Long> staffIds = internalClient.getLongList(identityServiceUrl + "/internal/users/staff-ids");
        for (Long sid : staffIds) {
            Map<String, Object> notif = new LinkedHashMap<>();
            notif.put("userId", sid);
            notif.put("title", "Có báo cáo vi phạm mới cần xử lý");
            notif.put("content", principal.getFullName() + " vừa báo cáo " + cleanTargetType + " #" + numTargetId + " với lý do " + reason + ".");
            notif.put("type", "WARNING");
            notif.put("referenceId", reportId);
            notif.put("linkUrl", "/moderator/reports");
            internalClient.post(interactionServiceUrl + "/internal/notifications", notif);
        }

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("id", reportId);
        data.put("evidenceImageUrl", cleanEvidenceUrl);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.created("Đã gửi báo cáo vi phạm đến Ban Kiểm Duyệt STU!", data));
    }

    @GetMapping("/api/v1/reports/{id:[0-9]+}")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getReportById(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id) {
        if (principal == null) return fail(401, "Chưa đăng nhập");
        if (id == null || id <= 0) return fail(400, "Mã báo cáo vi phạm không hợp lệ");

        List<Map<String, Object>> rows = jdbcTemplate.queryForList("SELECT * FROM reports WHERE id = ? LIMIT 1", id);
        if (rows.isEmpty()) return fail(404, "Không tìm thấy hồ sơ báo cáo vi phạm");

        Map<String, Object> rep = enrichReports(rows).get(0);
        boolean isStaff = principal.isStaff();
        boolean isReporter = Objects.equals(InternalServiceClient.toLong(rep.get("reporter_id")), principal.getId());
        String tType = InternalServiceClient.toStr(rep.get("target_type"));
        boolean isAffected = ("USER".equals(tType) && Objects.equals(InternalServiceClient.toLong(rep.get("target_id")), principal.getId()))
                || ("LISTING".equals(tType) && Objects.equals(InternalServiceClient.toLong(rep.get("listingSellerId")), principal.getId()));

        if (!isStaff && !isReporter && !isAffected) {
            return fail(403, "Bạn không có quyền xem chi tiết hồ sơ báo cáo này");
        }
        return ResponseEntity.ok(ApiResponse.success(rep));
    }

    @GetMapping("/api/v1/moderation/reports")
    @PreAuthorize("hasAnyRole('MODERATOR', 'ADMIN')")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getAllReports() {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT * FROM reports
                ORDER BY CASE WHEN status = 'PENDING' THEN 0 WHEN status = 'INVESTIGATING' THEN 1 ELSE 2 END ASC, id DESC
                """
        );
        return ResponseEntity.ok(ApiResponse.success(enrichReports(rows)));
    }

    @PatchMapping("/api/v1/moderation/reports/{id:[0-9]+}")
    @PreAuthorize("hasAnyRole('MODERATOR', 'ADMIN')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> resolveReport(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        if (id == null || id <= 0) return fail(400, "Mã báo cáo vi phạm không hợp lệ");

        String status = body.get("status") != null ? body.get("status").toString().trim().toUpperCase(Locale.ROOT) : "RESOLVED";
        String resolutionAction = body.get("resolutionAction") != null ? body.get("resolutionAction").toString().trim().toUpperCase(Locale.ROOT) : "WARNING_SENT";
        String cleanNotes = body.get("resolutionNotes") != null ? body.get("resolutionNotes").toString().trim() : "";
        boolean forwardToCtsv = body.get("forwardToCtsv") instanceof Boolean b && b;

        if (!Set.of("INVESTIGATING", "RESOLVED", "DISMISSED").contains(status)) {
            return fail(400, "Trạng thái xử lý báo cáo không hợp lệ");
        }
        if (!Set.of("NO_ACTION", "WARNING_SENT", "CONTENT_REMOVED", "USER_TEMPORARILY_BANNED", "USER_PERMANENTLY_BANNED", "FORWARDED_CTSV").contains(resolutionAction)) {
            return fail(400, "Hình thức xử lý vi phạm không hợp lệ");
        }

        List<Map<String, Object>> repRows = jdbcTemplate.queryForList("SELECT * FROM reports WHERE id = ?", id);
        if (repRows.isEmpty()) return fail(404, "Không tìm thấy hồ sơ báo cáo vi phạm");
        Map<String, Object> report = repRows.get(0);
        String curStatus = String.valueOf(report.get("status"));
        if ("RESOLVED".equals(curStatus) || "DISMISSED".equals(curStatus)) {
            return fail(409, "Hồ sơ báo cáo vi phạm này đã được xử lý hoàn tất trước đó, không thể xử lý lặp lại!");
        }

        boolean isPunitive = Set.of("CONTENT_REMOVED", "USER_TEMPORARILY_BANNED", "USER_PERMANENTLY_BANNED", "FORWARDED_CTSV").contains(resolutionAction);
        if (isPunitive && cleanNotes.length() < 5) {
            return fail(400, "Vui lòng nhập lý do / ghi chú xử lý chi tiết (tối thiểu 5 ký tự) khi gỡ bài, khóa tài khoản hoặc chuyển Phòng CTSV.");
        }

        String dbAction = Set.of("NO_ACTION", "WARNING_SENT", "CONTENT_REMOVED", "USER_TEMPORARILY_BANNED", "USER_PERMANENTLY_BANNED").contains(resolutionAction)
                ? resolutionAction : "WARNING_SENT";

        String targetType = String.valueOf(report.get("target_type"));
        long targetId = ((Number) report.get("target_id")).longValue();
        long reporterId = ((Number) report.get("reporter_id")).longValue();

        Long offendingUserId = null;
        String offendingListingTitle = null;
        if ("LISTING".equals(targetType)) {
            Map<String, Object> lMap = internalClient.getMap(listingServiceUrl + "/internal/listings/" + targetId);
            if (!lMap.isEmpty()) {
                offendingUserId = InternalServiceClient.toLong(lMap.get("sellerId"));
                offendingListingTitle = InternalServiceClient.toStr(lMap.get("title"));
            }
        } else if ("USER".equals(targetType)) {
            offendingUserId = targetId;
        }

        if (offendingUserId != null && ("USER_TEMPORARILY_BANNED".equals(dbAction) || "USER_PERMANENTLY_BANNED".equals(dbAction))) {
            if (Objects.equals(offendingUserId, principal.getId())) {
                return fail(403, "Bạn không thể tự khóa tài khoản của chính mình qua quy trình báo cáo!");
            }
            Map<String, Object> offUser = internalClient.getMap(identityServiceUrl + "/internal/users/" + offendingUserId);
            String offRole = InternalServiceClient.toStr(offUser.get("role"));
            if ("ADMIN".equalsIgnoreCase(offRole)) {
                return fail(403, "Không thể khóa tài khoản Quản trị viên (ADMIN) từ chức năng xử lý báo cáo vi phạm!");
            }
            if ("MODERATOR".equalsIgnoreCase(principal.getRole()) && "MODERATOR".equalsIgnoreCase(offRole)) {
                return fail(403, "Kiểm duyệt viên không có quyền khóa tài khoản của Kiểm duyệt viên khác; vui lòng chuyển Quản trị viên xử lý!");
            }
        }

        String finalNotes = ("FORWARDED_CTSV".equals(resolutionAction) || forwardToCtsv)
                ? "[Chuyển hồ sơ Phòng Công tác Sinh viên STU] " + (!cleanNotes.isEmpty() ? cleanNotes : "Vi phạm nghiêm trọng cần Phòng CTSV xác minh.")
                : (!cleanNotes.isEmpty() ? cleanNotes : "Đã xử lý bởi " + principal.getFullName());

        jdbcTemplate.update(
                """
                UPDATE reports
                SET status = ?, assigned_moderator_id = ?, resolution_action = ?, resolution_notes = ?,
                    resolved_at = CASE WHEN ? IN ('RESOLVED', 'DISMISSED') THEN NOW() ELSE resolved_at END
                WHERE id = ?
                """,
                status, principal.getId(), dbAction, finalNotes, status, id
        );

        if ("RESOLVED".equals(status)) {
            if ("CONTENT_REMOVED".equals(dbAction) && "LISTING".equals(targetType)) {
                internalClient.patch(listingServiceUrl + "/internal/listings/" + targetId + "/status-internal", Map.of("status", "HIDDEN"));
                if (offendingUserId != null) {
                    Map<String, Object> n = new LinkedHashMap<>();
                    n.put("userId", offendingUserId);
                    n.put("title", "Tin đăng của bạn đã bị gỡ do vi phạm quy chế STU");
                    n.put("content", "Tin đăng \"" + (offendingListingTitle != null ? offendingListingTitle : "#" + targetId)
                            + "\" đã bị Ban Kiểm Duyệt STU gỡ khỏi sàn theo hồ sơ báo cáo #" + id + ". Lý do: " + finalNotes);
                    n.put("type", "WARNING");
                    n.put("referenceId", id);
                    n.put("linkUrl", "/my-listings");
                    internalClient.post(interactionServiceUrl + "/internal/notifications", n);
                }
            }

            if (offendingUserId != null && Set.of("WARNING_SENT", "USER_TEMPORARILY_BANNED", "USER_PERMANENTLY_BANNED").contains(dbAction)) {
                String penaltyType = "USER_PERMANENTLY_BANNED".equals(dbAction) ? "PERMANENT_BAN"
                        : ("USER_TEMPORARILY_BANNED".equals(dbAction) ? "TEMPORARY_BAN" : "WARNING");
                Integer durationDays = "TEMPORARY_BAN".equals(penaltyType) ? 7 : null;
                Timestamp expiresAt = "TEMPORARY_BAN".equals(penaltyType) ? Timestamp.from(Instant.now().plusSeconds(7L * 86400)) : null;

                jdbcTemplate.update(
                        "INSERT INTO penalties (user_id, report_id, penalty_type, reason, duration_days, issued_by, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                        offendingUserId, id, penaltyType, finalNotes.length() > 250 ? finalNotes.substring(0, 250) : finalNotes,
                        durationDays, principal.getId(), expiresAt
                );

                if ("TEMPORARY_BAN".equals(penaltyType) || "PERMANENT_BAN".equals(penaltyType)) {
                    internalClient.patch(identityServiceUrl + "/internal/users/" + offendingUserId + "/lock", Map.of("status", "LOCKED"));
                    internalClient.patch(listingServiceUrl + "/internal/listings/seller/" + offendingUserId + "/visibility", Map.of("action", "HIDE"));
                }

                Map<String, Object> n = new LinkedHashMap<>();
                n.put("userId", offendingUserId);
                n.put("title", "WARNING".equals(penaltyType) ? "Cảnh cáo vi phạm từ Ban Kiểm Duyệt STU" : "Tài khoản bị hạn chế do vi phạm quy chế STU");
                n.put("content", finalNotes);
                n.put("type", "WARNING");
                n.put("referenceId", id);
                n.put("linkUrl", "/profile");
                internalClient.post(interactionServiceUrl + "/internal/notifications", n);
            }
        }

        // Notify reporter (include referenceId so "Xem chi tiết" modal opens directly!)
        Map<String, Object> repNotif = new LinkedHashMap<>();
        repNotif.put("userId", reporterId);
        repNotif.put("title", "Báo cáo vi phạm của bạn đã được cập nhật");
        repNotif.put("content", "Ban Kiểm Duyệt STU đã cập nhật báo cáo #" + id + " (" + status + "). Ghi chú: " + finalNotes);
        repNotif.put("type", "SYSTEM");
        repNotif.put("referenceId", id);
        repNotif.put("linkUrl", "/notifications");
        internalClient.post(interactionServiceUrl + "/internal/notifications", repNotif);

        String logAction = "FORWARDED_CTSV".equals(resolutionAction) ? "FORWARD_CTSV"
                : ("INVESTIGATING".equals(status) ? "INVESTIGATE_REPORT" : "RESOLVE_REPORT_" + dbAction);

        jdbcTemplate.update(
                "INSERT INTO moderation_audit_logs (moderator_id, action_type, target_type, target_id, reason) VALUES (?, ?, ?, ?, ?)",
                principal.getId(), logAction, targetType, targetId,
                ("Báo cáo #" + id + ": " + finalNotes).length() > 255
                        ? ("Báo cáo #" + id + ": " + finalNotes).substring(0, 255)
                        : ("Báo cáo #" + id + ": " + finalNotes)
        );

        internalClient.post(identityServiceUrl + "/internal/audit-logs", Map.of(
                "actorId", principal.getId(),
                "actorName", principal.getFullName(),
                "actorRole", principal.getRole(),
                "action", logAction,
                "targetType", "REPORT",
                "targetId", String.valueOf(id),
                "details", principal.getFullName() + " xử lý báo cáo #" + id + " (" + status + " / " + resolutionAction + "): " + finalNotes
        ));

        return ResponseEntity.ok(ApiResponse.success("Đã xử lý báo cáo vi phạm thành công!",
                Map.of("id", id, "status", status, "resolutionAction", dbAction)));
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> enrichReports(List<Map<String, Object>> rows) {
        if (rows.isEmpty()) return Collections.emptyList();
        Set<Long> listingIds = new LinkedHashSet<>();
        Set<Long> userIds = new LinkedHashSet<>();

        for (Map<String, Object> r : rows) {
            Long repId = InternalServiceClient.toLong(r.get("reporter_id"));
            Long modId = InternalServiceClient.toLong(r.get("assigned_moderator_id"));
            Long tId = InternalServiceClient.toLong(r.get("target_id"));
            String tType = InternalServiceClient.toStr(r.get("target_type"));
            if (repId != null) userIds.add(repId);
            if (modId != null) userIds.add(modId);
            if ("LISTING".equals(tType) && tId != null) listingIds.add(tId);
            if ("USER".equals(tType) && tId != null) userIds.add(tId);
        }

        Map<String, Object> listingsById = listingIds.isEmpty() ? Collections.emptyMap()
                : internalClient.getMap(listingServiceUrl + "/internal/listings/batch?ids=" + InternalServiceClient.joinIds(listingIds));

        for (Object obj : listingsById.values()) {
            if (obj instanceof Map<?, ?> l) {
                Long sid = InternalServiceClient.toLong(l.get("sellerId"));
                if (sid != null) userIds.add(sid);
            }
        }

        Map<String, Object> usersById = userIds.isEmpty() ? Collections.emptyMap()
                : internalClient.getMap(identityServiceUrl + "/internal/users/batch?ids=" + InternalServiceClient.joinIds(userIds));

        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> r : rows) {
            Map<String, Object> m = new LinkedHashMap<>(r);
            m.put("reporterId", r.get("reporter_id"));
            m.put("targetType", r.get("target_type"));
            m.put("targetId", r.get("target_id"));
            m.put("evidenceImageUrl", r.get("evidence_image_url"));
            m.put("assignedModeratorId", r.get("assigned_moderator_id"));
            m.put("resolutionAction", r.get("resolution_action"));
            m.put("resolutionNotes", r.get("resolution_notes"));
            m.put("resolvedAt", r.get("resolved_at"));
            m.put("createdAt", r.get("created_at"));

            Object repU = usersById.get(String.valueOf(r.get("reporter_id")));
            if (repU instanceof Map<?, ?> u) {
                m.put("reporterName", u.get("fullName"));
                m.put("reporterStudentCode", u.get("studentCode"));
            }

            Object modU = usersById.get(String.valueOf(r.get("assigned_moderator_id")));
            if (modU instanceof Map<?, ?> u) {
                m.put("moderatorName", u.get("fullName"));
            }

            String tType = InternalServiceClient.toStr(r.get("target_type"));
            Long targetUserId = null;
            if ("LISTING".equals(tType)) {
                Object lObj = listingsById.get(String.valueOf(r.get("target_id")));
                if (lObj instanceof Map<?, ?> l) {
                    m.put("listingTitle", l.get("title"));
                    m.put("listingPrice", l.get("price"));
                    m.put("listingStatus", l.get("status"));
                    m.put("listingSellerId", l.get("sellerId"));
                    targetUserId = InternalServiceClient.toLong(l.get("sellerId"));
                }
            } else if ("USER".equals(tType)) {
                targetUserId = InternalServiceClient.toLong(r.get("target_id"));
            }

            if (targetUserId != null) {
                Object targetU = usersById.get(String.valueOf(targetUserId));
                if (targetU instanceof Map<?, ?> u) {
                    m.put("targetUserName", u.get("fullName"));
                    m.put("targetUserStudentCode", u.get("studentCode"));
                    m.put("targetUserRole", u.get("role"));
                }
            }

            out.add(m);
        }
        return out;
    }

    private static <T> ResponseEntity<ApiResponse<T>> fail(int status, String message) {
        return ResponseEntity.status(status).body(ApiResponse.<T>builder().success(false).code(status).message(message).build());
    }
}

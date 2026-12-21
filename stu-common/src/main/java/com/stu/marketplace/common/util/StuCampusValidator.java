package com.stu.marketplace.common.util;

import java.util.List;

/**
 * Validates that student meetup locations are inside STU Campus (180 Cao Lo, District 8, HCMC).
 */
public final class StuCampusValidator {

    public static final List<String> CAMPUS_KEYWORDS = List.of(
            "stu", "180 cao lỗ", "cao lỗ", "sảnh a", "sảnh b", "sảnh c", "sảnh",
            "thư viện", "căn tin", "canteen", "xưởng", "sân trường", "sân bóng",
            "cổng chính", "cổng sau", "khu a", "khu b", "khu c",
            "tòa nhà a", "tòa nhà b", "tòa nhà trung tâm", "khuôn viên", "ghế đá"
    );

    private StuCampusValidator() {}

    public static boolean isValidCampusLocation(String location) {
        if (location == null || location.trim().isEmpty()) return false;
        String lower = location.toLowerCase();
        if (lower.contains("ngoài trường") || lower.contains("bên ngoài")) return false;
        return CAMPUS_KEYWORDS.stream().anyMatch(lower::contains);
    }
}

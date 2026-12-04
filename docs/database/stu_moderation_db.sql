CREATE DATABASE IF NOT EXISTS `stu_moderation_db` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `stu_moderation_db`;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `forbidden_keywords`;
CREATE TABLE `forbidden_keywords` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `keyword` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `category` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PROHIBITED_ITEM',
  `severity` enum('AUTO_REJECT','FLAG_FOR_REVIEW') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'FLAG_FOR_REVIEW',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `keyword` (`keyword`),
  KEY `idx_keywords_active` (`is_active`)
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `forbidden_keywords` (`id`, `keyword`, `category`, `severity`, `is_active`, `created_at`) VALUES
(1, 'vũ khí', 'WEAPON', 'AUTO_REJECT', 1, '2026-11-17 14:34:42'),
(2, 'chất cấm', 'ILLEGAL_SUBSTANCE', 'AUTO_REJECT', 1, '2026-11-17 14:34:42'),
(3, 'thi hộ', 'ACADEMIC_DISHONESTY', 'AUTO_REJECT', 1, '2026-11-17 14:34:42'),
(4, 'lừa đảo', 'FRAUD', 'FLAG_FOR_REVIEW', 1, '2026-11-17 14:34:42'),
(5, 'hàng giả', 'COUNTERFEIT', 'FLAG_FOR_REVIEW', 1, '2026-12-02 13:58:05'),
(6, 'bằng giả', 'ACADEMIC_DISHONESTY', 'AUTO_REJECT', 1, '2026-12-02 13:58:05'),
(7, 'làm bài hộ', 'ACADEMIC_DISHONESTY', 'AUTO_REJECT', 1, '2026-12-02 13:58:05'),
(8, 'chất kích thích', 'ILLEGAL_SUBSTANCE', 'AUTO_REJECT', 1, '2026-12-02 13:58:05'),
(9, 'dao kiếm', 'WEAPON', 'AUTO_REJECT', 1, '2026-12-02 13:58:05'),
(10, 'đặt cọc trước', 'FRAUD', 'FLAG_FOR_REVIEW', 1, '2026-12-02 13:58:05');

DROP TABLE IF EXISTS `moderation_audit_logs`;
CREATE TABLE `moderation_audit_logs` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `moderator_id` bigint unsigned NOT NULL COMMENT 'Logical reference to Identity Service',
  `action_type` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `target_type` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `target_id` bigint unsigned NOT NULL,
  `reason` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_audit_moderator` (`moderator_id`),
  KEY `idx_audit_target` (`target_type`,`target_id`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `moderation_audit_logs` (`id`, `moderator_id`, `action_type`, `target_type`, `target_id`, `reason`, `created_at`) VALUES
(1, 2, 'APPROVE_LISTING', 'LISTING', 1, 'Kiểm tra hình ảnh và mô tả giáo trình Lập trình Web STU hợp lệ', '2026-11-29 13:58:05'),
(2, 2, 'VERIFY_STUDENT', 'USER', 3, 'Đối chiếu MSSV DH52201642 & thẻ sinh viên STU hợp lệ', '2026-11-30 13:58:05'),
(3, 2, 'VERIFY_STUDENT', 'USER', 4, 'Đối chiếu MSSV DH52200413 & thẻ sinh viên STU hợp lệ', '2026-11-30 13:58:05'),
(4, 1, 'REJECT_LISTING', 'LISTING', 46, 'Giá trị cao bất thường (12.500.000 đ) - Yêu cầu xác minh lại theo quy chế STU', '2026-12-01 13:58:05');

DROP TABLE IF EXISTS `penalties`;
CREATE TABLE `penalties` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL COMMENT 'Logical reference to Identity Service',
  `report_id` bigint unsigned DEFAULT NULL COMMENT 'Optional logical reference to reports.id',
  `penalty_type` enum('WARNING','TEMPORARY_BAN','PERMANENT_BAN') COLLATE utf8mb4_unicode_ci NOT NULL,
  `reason` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `duration_days` int DEFAULT NULL COMMENT 'Duration in days for TEMPORARY_BAN, null otherwise',
  `issued_by` bigint unsigned NOT NULL COMMENT 'Logical reference to Identity Service (moderator)',
  `expires_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_penalties_user` (`user_id`),
  KEY `idx_penalties_type` (`penalty_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS `reports`;
CREATE TABLE `reports` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `reporter_id` bigint unsigned NOT NULL COMMENT 'Logical reference to Identity Service',
  `target_type` enum('LISTING','USER','COMMENT','MESSAGE') COLLATE utf8mb4_unicode_ci NOT NULL,
  `target_id` bigint unsigned NOT NULL COMMENT 'Polymorphic logical ID',
  `reason` enum('SPAM','PROHIBITED_GOODS','FRAUD_SCAM','OFFENSIVE_CONTENT','INAPPROPRIATE_BEHAVIOR','OTHER') COLLATE utf8mb4_unicode_ci NOT NULL,
  `details` text COLLATE utf8mb4_unicode_ci,
  `evidence_image_url` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` enum('PENDING','INVESTIGATING','RESOLVED','DISMISSED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `assigned_moderator_id` bigint unsigned DEFAULT NULL COMMENT 'Logical reference to Identity Service',
  `resolution_action` enum('NO_ACTION','WARNING_SENT','CONTENT_REMOVED','USER_TEMPORARILY_BANNED','USER_PERMANENTLY_BANNED') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `resolution_notes` text COLLATE utf8mb4_unicode_ci,
  `resolved_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_reports_status` (`status`),
  KEY `idx_reports_target` (`target_type`,`target_id`),
  KEY `idx_reports_reporter` (`reporter_id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `reports` (`id`, `reporter_id`, `target_type`, `target_id`, `reason`, `details`, `evidence_image_url`, `status`, `assigned_moderator_id`, `resolution_action`, `resolution_notes`, `resolved_at`, `created_at`) VALUES
(1, 4, 'LISTING', 46, 'OTHER', 'Tin đăng laptop có giá trị vượt 10 triệu VNĐ, đề nghị kiểm duyệt viên kiểm tra kỹ trước khi giao dịch tại trường.', NULL, 'RESOLVED', 2, 'CONTENT_REMOVED', 'Đã kiểm tra và từ chối hiển thị công khai bài đăng #46.', '2026-12-01 13:58:05', '2026-11-30 13:58:05');

SET FOREIGN_KEY_CHECKS = 1;

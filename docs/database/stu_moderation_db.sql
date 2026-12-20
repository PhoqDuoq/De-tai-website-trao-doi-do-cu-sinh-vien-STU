-- MySQL dump 10.13  Distrib 8.0.21, for Win64 (x86_64)
--
-- Host: 127.0.0.1    Database: stu_moderation_db
-- ------------------------------------------------------
-- Server version	8.0.21

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Current Database: `stu_moderation_db`
--

CREATE DATABASE /*!32312 IF NOT EXISTS*/ `stu_moderation_db` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci */ /*!80016 DEFAULT ENCRYPTION='N' */;

USE `stu_moderation_db`;

--
-- Table structure for table `forbidden_keywords`
--

DROP TABLE IF EXISTS `forbidden_keywords`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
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
) ENGINE=InnoDB AUTO_INCREMENT=16 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `forbidden_keywords`
--

LOCK TABLES `forbidden_keywords` WRITE;
/*!40000 ALTER TABLE `forbidden_keywords` DISABLE KEYS */;
INSERT INTO `forbidden_keywords` VALUES (1,'vũ khí','WEAPON','AUTO_REJECT',1,'2026-11-17 14:34:42'),(2,'chất cấm','ILLEGAL_SUBSTANCE','AUTO_REJECT',1,'2026-11-17 14:34:42'),(3,'thi hộ','ACADEMIC_DISHONESTY','AUTO_REJECT',1,'2026-11-17 14:34:42'),(4,'lừa đảo','FRAUD','FLAG_FOR_REVIEW',1,'2026-11-17 14:34:42'),(5,'hàng giả','COUNTERFEIT','FLAG_FOR_REVIEW',1,'2026-12-02 13:58:05'),(6,'bằng giả','ACADEMIC_DISHONESTY','AUTO_REJECT',1,'2026-12-02 13:58:05'),(7,'làm bài hộ','ACADEMIC_DISHONESTY','AUTO_REJECT',1,'2026-12-02 13:58:05'),(8,'chất kích thích','ILLEGAL_SUBSTANCE','AUTO_REJECT',1,'2026-12-02 13:58:05'),(9,'dao kiếm','WEAPON','AUTO_REJECT',1,'2026-12-02 13:58:05'),(10,'đặt cọc trước','FRAUD','FLAG_FOR_REVIEW',1,'2026-12-02 13:58:05'),(15,'thuốc lá điện tử','PROHIBITED_ITEM','AUTO_REJECT',1,'2026-12-10 18:15:05');
/*!40000 ALTER TABLE `forbidden_keywords` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `moderation_audit_logs`
--

DROP TABLE IF EXISTS `moderation_audit_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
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
) ENGINE=InnoDB AUTO_INCREMENT=60 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `moderation_audit_logs`
--

LOCK TABLES `moderation_audit_logs` WRITE;
/*!40000 ALTER TABLE `moderation_audit_logs` DISABLE KEYS */;
INSERT INTO `moderation_audit_logs` VALUES (1,2,'APPROVE_LISTING','LISTING',1,'Kiểm tra hình ảnh và mô tả giáo trình Lập trình Web STU hợp lệ','2026-11-29 13:58:05'),(2,2,'VERIFY_STUDENT','USER',3,'Đối chiếu MSSV DH52201642 & thẻ sinh viên STU hợp lệ','2026-11-30 13:58:05'),(3,2,'VERIFY_STUDENT','USER',4,'Đối chiếu MSSV DH52200413 & thẻ sinh viên STU hợp lệ','2026-11-30 13:58:05'),(4,1,'REJECT_LISTING','LISTING',46,'Giá trị cao bất thường (12.500.000 đ) - Yêu cầu xác minh lại theo quy chế STU','2026-12-01 13:58:05'),(8,2,'REJECT_LISTING','LISTING',59,'Từ chối tin đăng #59: \"Tang giao trinh C++ cho SV STU\" - Lý do: Thieu anh chup thuc te san pham','2026-12-04 18:08:50'),(9,2,'APPROVE_LISTING','LISTING',59,'Phê duyệt hiển thị tin đăng #59: \"Tang giao trinh C++ cho SV STU\" (0 đ)','2026-12-04 18:08:50'),(15,2,'REJECT_LISTING','LISTING',62,'Từ chối tin đăng #62: \"Tang giao trinh C++ cho SV STU\" - Lý do: Thieu anh chup thuc te san pham','2026-12-04 18:10:46'),(16,2,'APPROVE_LISTING','LISTING',62,'Phê duyệt hiển thị tin đăng #62: \"Tang giao trinh C++ cho SV STU\" (0 đ)','2026-12-04 18:10:46'),(20,2,'UPDATE_FORBIDDEN_KEYWORD','KEYWORD',6,'Cập nhật từ khóa \"bằng giả\" (AUTO_REJECT, active=0)','2026-12-04 18:17:55'),(21,2,'UPDATE_FORBIDDEN_KEYWORD','KEYWORD',6,'Cập nhật từ khóa \"bằng giả\" (AUTO_REJECT, active=1)','2026-12-04 18:18:00'),(22,2,'UPDATE_FORBIDDEN_KEYWORD','KEYWORD',1,'Cập nhật từ khóa \"vũ khí\" (AUTO_REJECT, active=0)','2026-12-04 18:18:18'),(23,2,'UPDATE_FORBIDDEN_KEYWORD','KEYWORD',1,'Cập nhật từ khóa \"vũ khí\" (AUTO_REJECT, active=1)','2026-12-04 18:18:20'),(27,1,'APPROVE_LISTING','LISTING',48,'Phê duyệt hiển thị tin đăng #48: \"Bộ thước chữ T và compa chuyên dụng Khoa Xây dựng / Kiến trúc\" (80.000 đ)','2026-12-04 18:29:40'),(28,1,'REJECT_LISTING','LISTING',65,'Từ chối tin đăng #65: \"Lập trình web\" - Lý do: Mức giá quá cao / bất thường so với đồ dùng cũ sinh viên STU','2026-12-09 04:36:37'),(29,2,'VERIFY_STUDENT','USER',10,'Đã đối chiếu đúng họ tên, MSSV DH52209876 và ảnh thẻ SV STU','2026-12-09 05:05:09'),(30,2,'REJECT_VERIFICATION','USER',9,'Đăng hình không hợp lệ','2026-12-09 05:08:28'),(31,2,'REJECT_VERIFICATION','USER',11,'Duyệt hồ sơ thẻ sinh viên Lâm Bảo Tồn (DH52201111) -> REJECTED','2026-12-09 05:10:40'),(32,4,'AUTO_REJECT_KEYWORD','LISTING',0,'Chặn tự động tin đăng chứa từ khóa cấm \"bằng giả\" (ACADEMIC_DISHONESTY)','2026-12-09 16:23:15'),(33,4,'AUTO_REJECT_KEYWORD','LISTING',0,'Chặn tự động tin đăng chứa từ khóa cấm \"bằng giả\" (ACADEMIC_DISHONESTY)','2026-12-09 16:23:36'),(34,4,'AUTO_REJECT_KEYWORD','LISTING',0,'Chặn tự động tin đăng chứa từ khóa cấm \"bằng giả\" (ACADEMIC_DISHONESTY)','2026-12-09 16:23:54'),(35,1,'APPROVE_LISTING','LISTING',66,'Phê duyệt hiển thị tin đăng #66: \"Bảng giá & Đèn bàn học chống cận Rạng Đông LED (Demo)\" (145.000 đ)','2026-12-09 16:25:29'),(36,4,'AUTO_REJECT_KEYWORD','LISTING',0,'Chặn tự động tin đăng chứa từ khóa cấm \"bằng giả\" (ACADEMIC_DISHONESTY)','2026-12-09 18:47:12'),(37,4,'AUTO_REJECT_KEYWORD','LISTING',0,'Chặn tự động tin đăng chứa từ khóa cấm \"bằng giả\" (ACADEMIC_DISHONESTY)','2026-12-09 18:48:47'),(38,4,'AUTO_REJECT_KEYWORD','LISTING',0,'Chặn tự động tin đăng chứa từ khóa cấm \"bằng giả\" (ACADEMIC_DISHONESTY)','2026-12-09 18:49:05'),(39,1,'APPROVE_LISTING','LISTING',67,'Phê duyệt hiển thị tin đăng #67: \"Máy tính khoa học Casio fx-580VN X (Demo SĐCN)\" (260.000 đ)','2026-12-09 18:50:57'),(40,1,'REJECT_LISTING','LISTING',68,'Từ chối tin đăng #68: \"Laptop Gaming cũ giá bất thường (Demo Từ chối SĐCN)\" - Lý do: Mức giá quá cao / bất thường so với đồ dùng cũ sinh viên STU','2026-12-09 18:51:12'),(41,1,'REJECT_LISTING','LISTING',45,'Từ chối tin đăng #45: \"Giáo Trình Toán A1\" - Lý do: Sản phẩm thuộc danh mục hàng cấm / không phù hợp quy chế trường STU','2026-12-09 18:58:12'),(42,2,'RESOLVE_REPORT_CONTENT_REMOVED','LISTING',66,'Báo cáo #7: Đã xác minh báo cáo: hình ảnh chưa khớp mô tả, tạm gỡ tin #66 theo quy chế STU.','2026-12-10 17:55:56'),(43,1,'REJECT_LISTING','LISTING',46,'Từ chối tin đăng #46: \"Laptop Gaming ASUS ROG Strix G15 SV STU\" - Lý do: Mô tả không đầy đủ tình trạng hoặc thông số kỹ thuật','2026-12-10 18:12:43'),(44,1,'ADD_FORBIDDEN_KEYWORD','KEYWORD',15,'Thêm từ khóa cấm \"thuốc lá điện tử\" (AUTO_REJECT)','2026-12-10 18:15:05'),(45,1,'UPDATE_FORBIDDEN_KEYWORD','KEYWORD',15,'Cập nhật từ khóa \"thuốc lá điện tử\" (AUTO_REJECT, active=0)','2026-12-10 18:15:11'),(46,1,'UPDATE_FORBIDDEN_KEYWORD','KEYWORD',10,'Cập nhật từ khóa \"đặt cọc trước\" (FLAG_FOR_REVIEW, active=0)','2026-12-10 18:15:13'),(47,1,'UPDATE_FORBIDDEN_KEYWORD','KEYWORD',15,'Cập nhật từ khóa \"thuốc lá điện tử\" (AUTO_REJECT, active=1)','2026-12-10 18:15:19'),(48,1,'UPDATE_FORBIDDEN_KEYWORD','KEYWORD',10,'Cập nhật từ khóa \"đặt cọc trước\" (FLAG_FOR_REVIEW, active=1)','2026-12-10 18:15:21'),(49,4,'AUTO_REJECT_KEYWORD','LISTING',0,'Chặn tự động tin đăng chứa từ khóa cấm \"bằng giả\" (ACADEMIC_DISHONESTY)','2026-12-13 04:46:49'),(50,1,'APPROVE_LISTING','LISTING',69,'Phê duyệt hiển thị tin đăng #69: \"Máy tính khoa học Casio fx-580VN X (Demo 3-in-1)\" (260.000 đ)','2026-12-13 04:48:09'),(51,1,'REJECT_LISTING','LISTING',70,'Từ chối tin đăng #70: \"Laptop Gaming cũ giá bất thường (Demo 3-in-1)\" - Lý do: Mức giá quá cao / bất thường so với đồ dùng cũ sinh viên STU','2026-12-13 04:48:20'),(52,2,'RESOLVE_REPORT_CONTENT_REMOVED','LISTING',66,'Báo cáo #13: Đã đối chiếu ảnh bằng chứng: tạm gỡ tin #66 theo quy chế STU.','2026-12-13 04:54:34'),(53,2,'RESOLVE_REPORT_NO_ACTION','LISTING',55,'Báo cáo #12: Không đủ căn cứ vi phạm trên tin #55, bác bỏ hồ sơ.','2026-12-13 04:54:45'),(54,2,'UPDATE_LISTING_STATUS','LISTING',46,'Chuyển trạng thái tin đăng #46 thành HIDDEN - Lý do: Vi Phạm','2026-12-13 09:36:28'),(55,2,'APPROVE_LISTING','LISTING',71,'Phê duyệt hiển thị tin đăng #71: \"abclhlkihiuhiuhiuhiughi;hiuhliug\" (10.000.000 đ)','2026-12-13 11:20:46'),(56,2,'APPROVE_LISTING','LISTING',72,'Phê duyệt hiển thị tin đăng #72: \"sadsdadashashdsashđ\" (50.000 đ)','2026-12-13 11:22:10'),(57,2,'RESOLVE_REPORT_CONTENT_REMOVED','LISTING',4,'Báo cáo #14: Bài đăng vi phạm quy chế sàn STU, đã tạm gỡ hiển thị.','2026-12-13 12:01:08'),(58,2,'RESOLVE_REPORT_CONTENT_REMOVED','LISTING',34,'Báo cáo #15: Bài đăng vi phạm quy chế sàn STU, đã tạm gỡ hiển thị.','2026-12-13 12:03:30'),(59,2,'RESOLVE_REPORT_CONTENT_REMOVED','LISTING',55,'Báo cáo #16: Gỡ bài đăng \"Bảng vẽ kỹ thuật A2 kèm bao da quai xách STU\" do vi phạm quy chế sàn STU.','2026-12-13 14:39:42');
/*!40000 ALTER TABLE `moderation_audit_logs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `penalties`
--

DROP TABLE IF EXISTS `penalties`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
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
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `penalties`
--

LOCK TABLES `penalties` WRITE;
/*!40000 ALTER TABLE `penalties` DISABLE KEYS */;
/*!40000 ALTER TABLE `penalties` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `reports`
--

DROP TABLE IF EXISTS `reports`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `reports` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `reporter_id` bigint unsigned NOT NULL COMMENT 'Logical reference to Identity Service',
  `target_type` enum('LISTING','USER','COMMENT','MESSAGE') COLLATE utf8mb4_unicode_ci NOT NULL,
  `target_id` bigint unsigned NOT NULL COMMENT 'Polymorphic logical ID',
  `reason` enum('SPAM','PROHIBITED_GOODS','FRAUD_SCAM','OFFENSIVE_CONTENT','INAPPROPRIATE_BEHAVIOR','OTHER') COLLATE utf8mb4_unicode_ci NOT NULL,
  `details` text COLLATE utf8mb4_unicode_ci,
  `evidence_image_url` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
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
) ENGINE=InnoDB AUTO_INCREMENT=17 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `reports`
--

LOCK TABLES `reports` WRITE;
/*!40000 ALTER TABLE `reports` DISABLE KEYS */;
INSERT INTO `reports` VALUES (1,9,'LISTING',46,'OTHER','Ảnh chụp hơi mờ, nhìn không rõ tình trạng món đồ.',NULL,'RESOLVED',2,'CONTENT_REMOVED','Đã nhắc người bán cập nhật lại ảnh rõ hơn.','2026-12-01 13:58:05','2026-11-30 13:58:05'),(12,12,'LISTING',55,'SPAM','Tin này đăng lâu rồi mà nhắn không thấy trả lời, nghi bán rồi.',NULL,'DISMISSED',2,'NO_ACTION','Kiểm tra thấy tin vẫn bình thường, không vi phạm.','2026-12-13 04:54:45','2026-12-13 04:52:06'),(13,3,'LISTING',66,'FRAUD_SCAM','Nhắn hỏi mua thì báo giá cao hơn lúc đăng, còn kêu chuyển cọc trước.','http://localhost:8080/api/v1/uploads/reports/1797137629878_4b7e9a33_demo_report_evidence.png','RESOLVED',2,'CONTENT_REMOVED','Đã xem ảnh chụp màn hình và gỡ tin đăng.','2026-12-13 04:54:34','2026-12-13 04:53:51'),(14,7,'LISTING',4,'SPAM','Thấy đăng lặp lại mấy bài giống y chang nhau ngoài trang chủ.',NULL,'RESOLVED',2,'CONTENT_REMOVED','Đã gỡ bớt bài đăng trùng.','2026-12-13 12:01:08','2026-12-13 11:57:19'),(15,9,'LISTING',34,'PROHIBITED_GOODS','Bài này rao bán đề thi photo chứ không phải sách giáo trình cũ.',NULL,'RESOLVED',2,'CONTENT_REMOVED','Đã gỡ tin đăng.','2026-12-13 12:03:30','2026-12-13 12:02:32'),(16,12,'LISTING',55,'OFFENSIVE_CONTENT','Mô tả bài đăng có mấy câu chửi thề đọc rất khó chịu.',NULL,'RESOLVED',2,'CONTENT_REMOVED','Đã gỡ tin đăng do dùng từ ngữ không phù hợp.','2026-12-13 14:39:42','2026-12-13 12:14:08');
/*!40000 ALTER TABLE `reports` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed

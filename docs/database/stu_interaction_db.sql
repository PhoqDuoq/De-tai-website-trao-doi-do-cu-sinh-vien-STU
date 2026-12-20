-- MySQL dump 10.13  Distrib 8.0.21, for Win64 (x86_64)
--
-- Host: 127.0.0.1    Database: stu_interaction_db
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
-- Current Database: `stu_interaction_db`
--

CREATE DATABASE /*!32312 IF NOT EXISTS*/ `stu_interaction_db` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci */ /*!80016 DEFAULT ENCRYPTION='N' */;

USE `stu_interaction_db`;

--
-- Table structure for table `comments`
--

DROP TABLE IF EXISTS `comments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `comments` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `listing_id` bigint unsigned NOT NULL COMMENT 'Logical reference to Listing Service',
  `user_id` bigint unsigned NOT NULL COMMENT 'Logical reference to Identity Service',
  `parent_id` bigint unsigned DEFAULT NULL COMMENT 'Self-reference for nested discussion replies',
  `content` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `fk_comments_parent` (`parent_id`),
  KEY `idx_comments_listing` (`listing_id`),
  CONSTRAINT `fk_comments_parent` FOREIGN KEY (`parent_id`) REFERENCES `comments` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `comments`
--

LOCK TABLES `comments` WRITE;
/*!40000 ALTER TABLE `comments` DISABLE KEYS */;
/*!40000 ALTER TABLE `comments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `conversations`
--

DROP TABLE IF EXISTS `conversations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `conversations` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `listing_id` bigint unsigned NOT NULL COMMENT 'Logical reference to Listing Service',
  `buyer_id` bigint unsigned NOT NULL COMMENT 'Logical reference to Identity Service',
  `seller_id` bigint unsigned NOT NULL COMMENT 'Logical reference to Identity Service',
  `last_message_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_conversation_participants` (`listing_id`,`buyer_id`,`seller_id`),
  KEY `idx_conversation_buyer` (`buyer_id`),
  KEY `idx_conversation_seller` (`seller_id`)
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `conversations`
--

LOCK TABLES `conversations` WRITE;
/*!40000 ALTER TABLE `conversations` DISABLE KEYS */;
INSERT INTO `conversations` VALUES (1,1,1,3,'2026-11-23 13:49:15','2026-11-22 08:07:36'),(3,44,1,4,'2026-11-22 17:38:13','2026-11-22 17:38:13'),(5,36,1,4,'2026-11-22 17:38:36','2026-11-22 17:38:36'),(7,57,3,5,'2026-12-04 18:16:27','2026-11-24 18:07:35'),(9,52,3,4,'2026-12-04 18:16:19','2026-12-04 18:16:19'),(11,1,7,3,'2026-12-09 04:37:36','2026-12-09 04:37:15');
/*!40000 ALTER TABLE `conversations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `favorites`
--

DROP TABLE IF EXISTS `favorites`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `favorites` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL COMMENT 'Logical reference to Identity Service',
  `listing_id` bigint unsigned NOT NULL COMMENT 'Logical reference to Listing Service',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user_listing` (`user_id`,`listing_id`),
  KEY `idx_favorites_listing` (`listing_id`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `favorites`
--

LOCK TABLES `favorites` WRITE;
/*!40000 ALTER TABLE `favorites` DISABLE KEYS */;
INSERT INTO `favorites` VALUES (1,1,43,'2026-11-18 03:27:53'),(2,7,57,'2026-12-09 04:56:38'),(3,4,53,'2026-12-09 19:10:04'),(4,8,1,'2026-12-13 05:11:07');
/*!40000 ALTER TABLE `favorites` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `messages`
--

DROP TABLE IF EXISTS `messages`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `messages` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `conversation_id` bigint unsigned NOT NULL,
  `sender_id` bigint unsigned NOT NULL COMMENT 'Logical reference to Identity Service',
  `message_type` enum('TEXT','IMAGE','LOCATION') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'TEXT',
  `content` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_read` tinyint(1) NOT NULL DEFAULT '0',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_messages_conversation_date` (`conversation_id`,`created_at`),
  CONSTRAINT `fk_messages_conversation` FOREIGN KEY (`conversation_id`) REFERENCES `conversations` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `messages`
--

LOCK TABLES `messages` WRITE;
/*!40000 ALTER TABLE `messages` DISABLE KEYS */;
INSERT INTO `messages` VALUES (1,1,3,'TEXT','Chào bạn, món đồ này hiện còn không ạ?',0,'2026-11-23 13:49:15'),(4,9,3,'TEXT','Chào bạn, bộ này còn đầy đủ phụ kiện và hoạt động tốt không bạn?',0,'2026-12-17 16:15:34'),(5,9,4,'TEXT','Còn đầy đủ hộp và cáp bạn ơi, mình mới dùng xong học kỳ vừa rồi nên còn rất mới.',0,'2026-12-17 16:20:34'),(6,9,3,'TEXT','Vậy sáng mai ra chơi 9h15 mình gặp ở Sảnh A xem đồ trực tiếp nha bạn!',0,'2026-12-17 16:25:34');
/*!40000 ALTER TABLE `messages` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `notifications`
--

DROP TABLE IF EXISTS `notifications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `notifications` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `title` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `content` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `type` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT 'SYSTEM',
  `reference_id` int DEFAULT NULL,
  `link_url` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_read` tinyint(1) DEFAULT '0',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=150 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `notifications`
--

LOCK TABLES `notifications` WRITE;
/*!40000 ALTER TABLE `notifications` DISABLE KEYS */;
INSERT INTO `notifications` VALUES (1,3,'Đề nghị hẹn gặp giao dịch mới','Lê Thảo Vy (DH52201456) đã gửi đề nghị hẹn gặp giao dịch cho món đồ \"Laptop Dell Latitude E5470\" tại Sảnh A lúc 14:30.','TRANSACTION',NULL,'/transactions',1,'2026-11-17 15:59:21'),(2,3,'Xác thực thẻ sinh viên STU thành công','Hồ sơ xác minh thẻ SV MSSV DH52201642 của bạn đã được Ban Cố Vấn trường STU phê duyệt chính thức.','VERIFICATION',NULL,'/profile',1,'2026-11-17 14:59:21'),(3,3,'Tin nhắn trao đổi mới từ bạn học','Trần Hoài Phong (DH52100889) đã gửi tin nhắn: \"Còn đầy đủ mic rời với hộp luôn bạn ơi, mai 9h sáng mình có tiết ở khu C STU nè.\"','MESSAGE',NULL,'/messages',1,'2026-11-17 12:59:21'),(4,3,'Kích hoạt gói Tin đăng nổi bật STU','Gói đẩy bài Trang chủ STU của bạn đã được kích hoạt thành công (thời hạn 7 ngày).','SYSTEM',NULL,'/my-listings',1,'2026-11-16 15:59:21'),(5,3,'Nhắc nhở an toàn từ Ban Cố vấn STU','Để tránh rủi ro, sinh viên STU vui lòng chỉ hẹn gặp và kiểm tra đồ dùng trực tiếp trong khuôn viên trường (180 Cao Lỗ).','SYSTEM',NULL,'/transactions',1,'2026-11-15 15:59:21'),(6,5,'Chào mừng gia nhập STU Marketplace!','Tài khoản sinh viên STU của bạn đã được khởi tạo thành công. Vui lòng xác minh thẻ sinh viên để bắt đầu trao đổi an toàn.','SYSTEM',NULL,'/verify-student',0,'2026-11-18 03:14:48'),(7,6,'Chào mừng gia nhập STU Marketplace!','Tài khoản sinh viên STU của bạn đã được khởi tạo thành công. Vui lòng xác minh thẻ sinh viên để bắt đầu trao đổi an toàn.','SYSTEM',NULL,'/verify-student',0,'2026-11-18 03:18:39'),(8,5,'Tài khoản của bạn đã bị KHÓA','Quản trị viên đã khóa tài khoản của bạn do vi phạm quy chế STU. Toàn bộ tin đăng đã bị ẩn và quyền giao dịch bị đình chỉ.','SYSTEM',NULL,'/profile',0,'2026-11-18 03:30:01'),(9,5,'Tài khoản đã được MỞ KHÓA','Quản trị viên đã kích hoạt lại tài khoản của bạn. Bạn có thể tiếp tục sử dụng đầy đủ chức năng của Sàn.','SYSTEM',NULL,'/',0,'2026-11-18 03:30:02'),(10,5,'Tài khoản của bạn đã bị KHÓA','Quản trị viên đã khóa tài khoản của bạn do vi phạm quy chế STU. Toàn bộ tin đăng đã bị ẩn và quyền giao dịch bị đình chỉ.','SYSTEM',NULL,'/profile',0,'2026-11-18 03:33:42'),(11,5,'Tài khoản đã được MỞ KHÓA','Quản trị viên đã kích hoạt lại tài khoản của bạn. Bạn có thể tiếp tục sử dụng đầy đủ chức năng của Sàn.','SYSTEM',NULL,'/',0,'2026-11-18 03:33:42'),(12,5,'Tài khoản của bạn đã bị KHÓA','Quản trị viên đã khóa tài khoản của bạn do vi phạm quy chế STU. Toàn bộ tin đăng đã bị ẩn và quyền giao dịch bị đình chỉ.','SYSTEM',NULL,'/profile',0,'2026-11-18 03:34:07'),(13,5,'Tài khoản đã được MỞ KHÓA','Quản trị viên đã kích hoạt lại tài khoản của bạn. Bạn có thể tiếp tục sử dụng đầy đủ chức năng của Sàn.','SYSTEM',NULL,'/',0,'2026-11-18 03:34:07'),(14,6,'Tài khoản của bạn đã bị KHÓA','Quản trị viên đã khóa tài khoản của bạn do vi phạm quy chế STU. Toàn bộ tin đăng đã bị ẩn và quyền giao dịch bị đình chỉ.','SYSTEM',NULL,'/profile',0,'2026-11-18 03:37:44'),(15,7,'Chào mừng gia nhập STU Marketplace!','Tài khoản sinh viên STU của bạn đã được khởi tạo thành công. Vui lòng xác minh thẻ sinh viên để bắt đầu trao đổi an toàn.','SYSTEM',NULL,'/verify-student',0,'2026-11-18 04:03:10'),(16,1,'⚠️ Cảnh báo tin giá cao bất thường cần duyệt','Sinh viên Hà Thiên Phúc (Người mua STU) vừa đăng tin #46 \"Laptop Gaming ASUS ROG Strix G15 SV STU\" (12.500.000 đ) đang chờ kiểm duyệt.','SYSTEM',NULL,NULL,1,'2026-11-22 07:50:58'),(17,3,'Tin đăng của bạn đã được duyệt!','Tin đăng \"Laptop Gaming ASUS ROG Strix G15 SV STU\" đã được Quản trị viên duyệt và đang hiển thị công khai trên sàn STU.','SYSTEM',NULL,NULL,0,'2026-11-22 07:53:43'),(18,4,'Tin đăng của bạn đã được duyệt!','Tin đăng \"Đồ án chuyên ngành\" đã được Quản trị viên duyệt và đang hiển thị công khai trên sàn STU.','SYSTEM',NULL,NULL,0,'2026-11-22 07:56:09'),(19,4,'Tin đăng của bạn đã được duyệt!','Tin đăng \"Đồ án chuyên ngành\" đã được Quản trị viên duyệt và đang hiển thị công khai trên sàn STU.','SYSTEM',NULL,NULL,0,'2026-11-22 07:56:12'),(20,3,'Tin đăng bị từ chối kiểm duyệt','Tin đăng \"Laptop Gaming ASUS ROG Strix G15 SV STU\" đã bị từ chối kiểm duyệt. Lý do: Sản phẩm thuộc danh mục hàng cấm / không phù hợp quy chế trường STU','WARNING',NULL,NULL,0,'2026-11-22 07:56:19'),(21,8,'Chào mừng gia nhập STU Marketplace!','Tài khoản sinh viên STU của bạn đã được khởi tạo thành công. Vui lòng xác minh thẻ sinh viên để bắt đầu trao đổi an toàn.','SYSTEM',NULL,'/verify-student',0,'2026-11-22 08:02:34'),(22,1,'Tin nhắn trao đổi mới từ bạn học','Hà Thiên Phúc (Người mua STU) đã gửi tin nhắn: \"Hello\"','MESSAGE',NULL,'/messages',1,'2026-11-23 13:49:15'),(24,1,'Tin đăng mới cần kiểm duyệt','Sinh viên Hà Thiên Phúc (Người mua STU) vừa đăng tin #58 \"Nhan thi ho mon toan STU\" (50.000 đ) đang chờ kiểm duyệt.','SYSTEM',NULL,'/admin/listings',1,'2026-12-04 18:08:50'),(25,2,'Tin đăng mới cần kiểm duyệt','Sinh viên Hà Thiên Phúc (Người mua STU) vừa đăng tin #58 \"Nhan thi ho mon toan STU\" (50.000 đ) đang chờ kiểm duyệt.','SYSTEM',NULL,'/moderator/listings',0,'2026-12-04 18:08:50'),(32,1,'Có báo cáo vi phạm mới cần xử lý','Dương Hoài Phong (Người bán STU) vừa báo cáo LISTING #59 với lý do SPAM.','WARNING',NULL,'/moderator/reports',1,'2026-12-04 18:08:50'),(33,2,'Có báo cáo vi phạm mới cần xử lý','Dương Hoài Phong (Người bán STU) vừa báo cáo LISTING #59 với lý do SPAM.','WARNING',NULL,'/moderator/reports',0,'2026-12-04 18:08:50'),(35,1,'Có báo cáo vi phạm mới cần xử lý','Dương Hoài Phong (Người bán STU) vừa báo cáo USER #1 với lý do OTHER.','WARNING',NULL,'/moderator/reports',1,'2026-12-04 18:08:50'),(36,2,'Có báo cáo vi phạm mới cần xử lý','Dương Hoài Phong (Người bán STU) vừa báo cáo USER #1 với lý do OTHER.','WARNING',NULL,'/moderator/reports',0,'2026-12-04 18:08:50'),(45,1,'Có báo cáo vi phạm mới cần xử lý','Dương Hoài Phong (Người bán STU) vừa báo cáo LISTING #62 với lý do SPAM.','WARNING',NULL,'/moderator/reports',1,'2026-12-04 18:10:46'),(46,2,'Có báo cáo vi phạm mới cần xử lý','Dương Hoài Phong (Người bán STU) vừa báo cáo LISTING #62 với lý do SPAM.','WARNING',NULL,'/moderator/reports',0,'2026-12-04 18:10:46'),(48,1,'Có báo cáo vi phạm mới cần xử lý','Dương Hoài Phong (Người bán STU) vừa báo cáo USER #1 với lý do OTHER.','WARNING',NULL,'/moderator/reports',1,'2026-12-04 18:10:47'),(49,2,'Có báo cáo vi phạm mới cần xử lý','Dương Hoài Phong (Người bán STU) vừa báo cáo USER #1 với lý do OTHER.','WARNING',NULL,'/moderator/reports',0,'2026-12-04 18:10:47'),(50,5,'Tin nhắn trao đổi mới từ bạn học','Hà Thiên Phúc (Người mua STU) đã gửi tin nhắn: \"Hole\"','MESSAGE',NULL,'/messages',0,'2026-12-04 18:16:27'),(57,7,'Tin đăng của bạn đã được duyệt!','Tin đăng \"Bộ thước chữ T và compa chuyên dụng Khoa Xây dựng / Kiến trúc\" đã được Ban Kiểm Duyệt STU duyệt và đang hiển thị công khai trên sàn.','SYSTEM',NULL,'/my-listings',0,'2026-12-04 18:29:40'),(58,1,'⚠️ Cảnh báo tin giá cao bất thường cần duyệt','Sinh viên Nguyễn Trung Hậu vừa đăng tin #65 \"Lập trình web\" (10.000.000 đ) đang chờ kiểm duyệt.','SYSTEM',NULL,'/admin/listings',1,'2026-12-09 04:35:54'),(59,2,'⚠️ Cảnh báo tin giá cao bất thường cần duyệt','Sinh viên Nguyễn Trung Hậu vừa đăng tin #65 \"Lập trình web\" (10.000.000 đ) đang chờ kiểm duyệt.','SYSTEM',NULL,'/moderator/listings',0,'2026-12-09 04:35:54'),(60,7,'Tin đăng bị từ chối kiểm duyệt','Tin đăng \"Lập trình web\" đã bị từ chối kiểm duyệt. Lý do: Mức giá quá cao / bất thường so với đồ dùng cũ sinh viên STU','WARNING',NULL,'/my-listings',0,'2026-12-09 04:36:37'),(61,3,'Tin nhắn trao đổi mới từ bạn học','Nguyễn Trung Hậu đã gửi tin nhắn: \"Hello\"','MESSAGE',NULL,'/messages',0,'2026-12-09 04:37:36'),(62,9,'Chào mừng gia nhập STU Marketplace!','Tài khoản sinh viên STU của bạn đã được khởi tạo thành công. Vui lòng xác minh thẻ sinh viên để bắt đầu trao đổi an toàn.','SYSTEM',NULL,'/verify-student',1,'2026-12-09 04:48:18'),(63,10,'Chào mừng gia nhập STU Marketplace!','Tài khoản sinh viên STU của bạn đã được khởi tạo thành công. Vui lòng tải ảnh thẻ sinh viên để Ban Kiểm Duyệt xác minh tài khoản.','SYSTEM',NULL,'/verify-student',0,'2026-12-09 05:04:14'),(64,1,'Hồ sơ xác minh thẻ SV mới cần duyệt','Sinh viên Nguyễn Minh Khôi (DH52209876) vừa nộp ảnh thẻ SV chờ Kiểm duyệt viên đối chiếu.','VERIFICATION',NULL,'/moderator/verifications',1,'2026-12-09 05:04:40'),(65,2,'Hồ sơ xác minh thẻ SV mới cần duyệt','Sinh viên Nguyễn Minh Khôi (DH52209876) vừa nộp ảnh thẻ SV chờ Kiểm duyệt viên đối chiếu.','VERIFICATION',NULL,'/moderator/verifications',0,'2026-12-09 05:04:40'),(66,10,'Xác thực thẻ sinh viên STU thành công','Hồ sơ xác minh MSSV DH52209876 của bạn đã được Ban Kiểm Duyệt STU phê duyệt. Bạn đã có huy hiệu \"SV STU Đã xác minh\".','VERIFICATION',NULL,'/profile',0,'2026-12-09 05:05:09'),(67,1,'Hồ sơ xác minh thẻ SV mới cần duyệt','Sinh viên Nguyễn Trung Hiếu (DH52200685) vừa nộp ảnh thẻ SV chờ Kiểm duyệt viên đối chiếu.','VERIFICATION',NULL,'/moderator/verifications',1,'2026-12-09 05:07:12'),(68,2,'Hồ sơ xác minh thẻ SV mới cần duyệt','Sinh viên Nguyễn Trung Hiếu (DH52200685) vừa nộp ảnh thẻ SV chờ Kiểm duyệt viên đối chiếu.','VERIFICATION',NULL,'/moderator/verifications',0,'2026-12-09 05:07:12'),(69,9,'Hồ sơ xác minh thẻ sinh viên bị từ chối','Hồ sơ xác minh bị từ chối. Lý do: Đăng hình không hợp lệ','VERIFICATION',NULL,'/profile',1,'2026-12-09 05:08:28'),(70,11,'Chào mừng gia nhập STU Marketplace!','Tài khoản sinh viên STU của bạn đã được khởi tạo thành công. Vui lòng tải ảnh thẻ sinh viên để Ban Kiểm Duyệt xác minh tài khoản.','SYSTEM',NULL,'/verify-student',0,'2026-12-09 05:10:11'),(71,2,'Hồ sơ xác minh thẻ SV mới cần duyệt','Sinh viên Lâm Bảo Tồn (DH52201111) vừa nộp ảnh thẻ SV chờ Kiểm duyệt viên đối chiếu.','VERIFICATION',NULL,'/moderator/verifications',0,'2026-12-09 05:10:22'),(72,1,'Hồ sơ xác minh thẻ SV mới cần duyệt','Sinh viên Lâm Bảo Tồn (DH52201111) vừa nộp ảnh thẻ SV chờ Kiểm duyệt viên đối chiếu.','VERIFICATION',NULL,'/moderator/verifications',1,'2026-12-09 05:10:22'),(73,11,'Hồ sơ xác minh thẻ sinh viên bị từ chối','Hồ sơ xác minh bị từ chối. Vui lòng chụp rõ mặt trước thẻ sinh viên STU và gửi lại.','VERIFICATION',NULL,'/profile',0,'2026-12-09 05:10:40'),(74,1,'Tin đăng mới cần kiểm duyệt','Sinh viên Dương Hoài Phong (Người bán STU) vừa đăng tin #66 \"Bảng giá & Đèn bàn học chống cận Rạng Đông LED (Demo)\" (150.000 đ) đang chờ kiểm duyệt.','SYSTEM',NULL,'/admin/listings',1,'2026-12-09 16:24:04'),(75,2,'Tin đăng mới cần kiểm duyệt','Sinh viên Dương Hoài Phong (Người bán STU) vừa đăng tin #66 \"Bảng giá & Đèn bàn học chống cận Rạng Đông LED (Demo)\" (150.000 đ) đang chờ kiểm duyệt.','SYSTEM',NULL,'/moderator/listings',0,'2026-12-09 16:24:04'),(76,4,'Tin đăng của bạn đã được duyệt!','Tin đăng \"Bảng giá & Đèn bàn học chống cận Rạng Đông LED (Demo)\" đã được Ban Kiểm Duyệt STU duyệt và đang hiển thị công khai trên sàn.','SYSTEM',NULL,'/my-listings',0,'2026-12-09 16:25:29'),(77,8,'Tài khoản của bạn đã bị KHÓA','Quản trị viên đã khóa tài khoản của bạn do vi phạm quy chế STU. Toàn bộ tin đăng đã bị ẩn và quyền giao dịch bị đình chỉ.','SYSTEM',NULL,'/profile',0,'2026-12-09 16:26:45'),(78,8,'Tài khoản đã được MỞ KHÓA','Quản trị viên đã kích hoạt lại tài khoản của bạn. Bạn có thể tiếp tục sử dụng đầy đủ chức năng của Sàn.','SYSTEM',NULL,'/',0,'2026-12-09 16:26:46'),(79,1,'Tin đăng mới cần kiểm duyệt','Sinh viên Dương Hoài Phong (Người bán STU) vừa đăng tin #67 \"Máy tính khoa học Casio fx-580VN X (Demo SĐCN)\" (280.000 đ) đang chờ kiểm duyệt.','SYSTEM',NULL,'/admin/listings',1,'2026-12-09 18:49:16'),(80,2,'Tin đăng mới cần kiểm duyệt','Sinh viên Dương Hoài Phong (Người bán STU) vừa đăng tin #67 \"Máy tính khoa học Casio fx-580VN X (Demo SĐCN)\" (280.000 đ) đang chờ kiểm duyệt.','SYSTEM',NULL,'/moderator/listings',0,'2026-12-09 18:49:16'),(81,1,'⚠️ Cảnh báo tin giá cao bất thường cần duyệt','Sinh viên Dương Hoài Phong (Người bán STU) vừa đăng tin #68 \"Laptop Gaming cũ giá bất thường (Demo Từ chối SĐCN)\" (15.500.000 đ) đang chờ kiểm duyệt.','SYSTEM',NULL,'/admin/listings',1,'2026-12-09 18:49:46'),(82,2,'⚠️ Cảnh báo tin giá cao bất thường cần duyệt','Sinh viên Dương Hoài Phong (Người bán STU) vừa đăng tin #68 \"Laptop Gaming cũ giá bất thường (Demo Từ chối SĐCN)\" (15.500.000 đ) đang chờ kiểm duyệt.','SYSTEM',NULL,'/moderator/listings',0,'2026-12-09 18:49:46'),(83,4,'Tin đăng của bạn đã được duyệt!','Tin đăng \"Máy tính khoa học Casio fx-580VN X (Demo SĐCN)\" đã được Ban Kiểm Duyệt STU duyệt và đang hiển thị công khai trên sàn.','SYSTEM',NULL,'/my-listings',1,'2026-12-09 18:50:57'),(84,4,'Tin đăng bị từ chối kiểm duyệt','Tin đăng \"Laptop Gaming cũ giá bất thường (Demo Từ chối SĐCN)\" đã bị từ chối kiểm duyệt. Lý do: Mức giá quá cao / bất thường so với đồ dùng cũ sinh viên STU','WARNING',NULL,'/my-listings',0,'2026-12-09 18:51:12'),(85,8,'Tài khoản của bạn đã bị KHÓA','Quản trị viên đã khóa tài khoản của bạn do vi phạm quy chế STU. Toàn bộ tin đăng đã bị ẩn và quyền giao dịch bị đình chỉ.','SYSTEM',NULL,'/profile',0,'2026-12-09 18:54:46'),(86,8,'Tài khoản đã được MỞ KHÓA','Quản trị viên đã kích hoạt lại tài khoản của bạn. Bạn có thể tiếp tục sử dụng đầy đủ chức năng của Sàn.','SYSTEM',NULL,'/',0,'2026-12-09 18:54:55'),(87,6,'Tin đăng bị từ chối kiểm duyệt','Tin đăng \"Giáo Trình Toán A1\" đã bị từ chối kiểm duyệt. Lý do: Sản phẩm thuộc danh mục hàng cấm / không phù hợp quy chế trường STU','WARNING',NULL,'/my-listings',0,'2026-12-09 18:58:12'),(88,4,'Kích hoạt gói Đẩy tin nổi bật STU','Hóa đơn INV-STU-183044: Gói \"Gói Sinh viên Tiêu chuẩn\" (0 đ / 30 ngày) cho tin \"Bảng giá & Đèn bàn học chống cận Rạng Đông LED (Demo)\" đã được kích hoạt.','SYSTEM',NULL,'/my-listings',0,'2026-12-09 19:06:23'),(89,4,'Kích hoạt gói Đẩy tin nổi bật STU','Hóa đơn INV-STU-198172: Gói \"Gói Đẩy Tin Nổi Bật 3 Ngày\" (10.000 đ / 3 ngày) cho tin \"Bảng giá & Đèn bàn học chống cận Rạng Đông LED (Demo)\" đã được kích hoạt.','SYSTEM',NULL,'/my-listings',0,'2026-12-09 19:06:38'),(90,4,'Kích hoạt gói Đẩy tin nổi bật STU','Hóa đơn INV-STU-198218: Gói \"Gói Đẩy Tin Nổi Bật 3 Ngày\" (10.000 đ / 3 ngày) cho tin \"Bảng giá & Đèn bàn học chống cận Rạng Đông LED (Demo)\" đã được kích hoạt.','SYSTEM',NULL,'/my-listings',0,'2026-12-09 19:06:38'),(91,4,'Kích hoạt gói Đẩy tin nổi bật STU','Hóa đơn INV-STU-237050: Gói \"Gói Đẩy Tin Nổi Bật 7 Ngày\" (15.000 đ / 7 ngày) cho tin \"Bảng giá & Đèn bàn học chống cận Rạng Đông LED (Demo)\" đã được kích hoạt.','SYSTEM',NULL,'/my-listings',0,'2026-12-09 19:07:17'),(92,3,'Bạn nhận được đánh giá mới từ bạn học STU','Dương Hoài Phong (Người bán STU) đã đánh giá 5★ cho giao dịch vừa hoàn tất.','SYSTEM',NULL,'/profile',1,'2026-12-09 19:09:26'),(93,4,'Bạn nhận được đánh giá mới từ bạn học STU','Hà Thiên Phúc (Người mua STU) đã đánh giá 5★ cho giao dịch vừa hoàn tất.','SYSTEM',NULL,'/profile',1,'2026-12-10 17:51:12'),(94,2,'Có báo cáo vi phạm mới cần xử lý','Hà Thiên Phúc (Người mua STU) vừa báo cáo LISTING #66 với lý do FRAUD_SCAM.','WARNING',NULL,'/moderator/reports',0,'2026-12-10 17:54:04'),(95,1,'Có báo cáo vi phạm mới cần xử lý','Hà Thiên Phúc (Người mua STU) vừa báo cáo LISTING #66 với lý do FRAUD_SCAM.','WARNING',NULL,'/moderator/reports',1,'2026-12-10 17:54:04'),(96,3,'Báo cáo vi phạm của bạn đã được cập nhật','Ban Kiểm Duyệt STU đã cập nhật báo cáo #7 (RESOLVED). Ghi chú: Đã xác minh báo cáo: hình ảnh chưa khớp mô tả, tạm gỡ tin #66 theo quy chế STU.','SYSTEM',NULL,'/notifications',1,'2026-12-10 17:55:56'),(97,2,'Có báo cáo vi phạm mới cần xử lý','Sinh Viên STU Mới vừa báo cáo USER #1 với lý do OTHER.','WARNING',NULL,'/moderator/reports',0,'2026-12-10 17:57:35'),(98,1,'Có báo cáo vi phạm mới cần xử lý','Sinh Viên STU Mới vừa báo cáo USER #1 với lý do OTHER.','WARNING',NULL,'/moderator/reports',1,'2026-12-10 17:57:35'),(99,2,'Có báo cáo vi phạm mới cần xử lý','Sinh Viên STU Mới vừa báo cáo USER #2 với lý do OTHER.','WARNING',NULL,'/moderator/reports',0,'2026-12-10 17:57:35'),(100,1,'Có báo cáo vi phạm mới cần xử lý','Sinh Viên STU Mới vừa báo cáo USER #2 với lý do OTHER.','WARNING',NULL,'/moderator/reports',1,'2026-12-10 17:57:35'),(101,4,'Cập nhật giao dịch TX-STU-2026-002','Hà Thiên Phúc (Người mua STU) xác nhận đã hoàn tất trao đổi trực tiếp tại STU cho sản phẩm \"Kit thực hành Arduino Uno R3 + Cảm biến IoT\".','TRANSACTION',NULL,'/transactions',1,'2026-12-10 18:01:59'),(102,2,'Có báo cáo vi phạm mới cần xử lý','Hà Thiên Phúc (Người mua STU) vừa báo cáo LISTING #55 với lý do SPAM.','WARNING',NULL,'/moderator/reports',0,'2026-12-10 18:07:59'),(103,1,'Có báo cáo vi phạm mới cần xử lý','Hà Thiên Phúc (Người mua STU) vừa báo cáo LISTING #55 với lý do SPAM.','WARNING',NULL,'/moderator/reports',1,'2026-12-10 18:07:59'),(104,2,'Có báo cáo vi phạm mới cần xử lý','Hà Thiên Phúc (Người mua STU) vừa báo cáo LISTING #2 với lý do OTHER.','WARNING',NULL,'/moderator/reports',0,'2026-12-10 18:09:00'),(105,1,'Có báo cáo vi phạm mới cần xử lý','Hà Thiên Phúc (Người mua STU) vừa báo cáo LISTING #2 với lý do OTHER.','WARNING',NULL,'/moderator/reports',1,'2026-12-10 18:09:00'),(106,3,'Tin đăng bị từ chối kiểm duyệt','Tin đăng \"Laptop Gaming ASUS ROG Strix G15 SV STU\" đã bị từ chối kiểm duyệt. Lý do: Mô tả không đầy đủ tình trạng hoặc thông số kỹ thuật','WARNING',NULL,'/my-listings',0,'2026-12-10 18:12:43'),(107,5,'Tài khoản của bạn đã bị KHÓA','Quản trị viên đã khóa tài khoản của bạn do vi phạm quy chế STU. Toàn bộ tin đăng đã bị ẩn và quyền giao dịch bị đình chỉ.','SYSTEM',NULL,'/profile',0,'2026-12-10 18:13:27'),(108,11,'Tài khoản của bạn đã bị KHÓA','Quản trị viên đã khóa tài khoản của bạn do vi phạm quy chế STU. Toàn bộ tin đăng đã bị ẩn và quyền giao dịch bị đình chỉ.','SYSTEM',NULL,'/profile',0,'2026-12-10 18:13:43'),(109,10,'Tài khoản của bạn đã bị KHÓA','Quản trị viên đã khóa tài khoản của bạn do vi phạm quy chế STU. Toàn bộ tin đăng đã bị ẩn và quyền giao dịch bị đình chỉ.','SYSTEM',NULL,'/profile',0,'2026-12-10 18:13:46'),(110,9,'Tài khoản của bạn đã bị KHÓA','Quản trị viên đã khóa tài khoản của bạn do vi phạm quy chế STU. Toàn bộ tin đăng đã bị ẩn và quyền giao dịch bị đình chỉ.','SYSTEM',NULL,'/profile',0,'2026-12-10 18:13:48'),(111,8,'Tài khoản của bạn đã bị KHÓA','Quản trị viên đã khóa tài khoản của bạn do vi phạm quy chế STU. Toàn bộ tin đăng đã bị ẩn và quyền giao dịch bị đình chỉ.','SYSTEM',NULL,'/profile',0,'2026-12-10 18:13:50'),(112,7,'Tài khoản của bạn đã bị KHÓA','Quản trị viên đã khóa tài khoản của bạn do vi phạm quy chế STU. Toàn bộ tin đăng đã bị ẩn và quyền giao dịch bị đình chỉ.','SYSTEM',NULL,'/profile',0,'2026-12-10 18:13:51'),(113,1,'Tin đăng mới cần kiểm duyệt','Sinh viên Dương Hoài Phong (Người bán STU) vừa đăng tin #69 \"Máy tính khoa học Casio fx-580VN X (Demo 3-in-1)\" (280.000 đ) đang chờ kiểm duyệt.','SYSTEM',NULL,'/admin/listings',1,'2026-12-13 04:47:01'),(114,2,'Tin đăng mới cần kiểm duyệt','Sinh viên Dương Hoài Phong (Người bán STU) vừa đăng tin #69 \"Máy tính khoa học Casio fx-580VN X (Demo 3-in-1)\" (280.000 đ) đang chờ kiểm duyệt.','SYSTEM',NULL,'/moderator/listings',0,'2026-12-13 04:47:01'),(115,1,'⚠️ Cảnh báo tin giá cao bất thường cần duyệt','Sinh viên Dương Hoài Phong (Người bán STU) vừa đăng tin #70 \"Laptop Gaming cũ giá bất thường (Demo 3-in-1)\" (15.500.000 đ) đang chờ kiểm duyệt.','SYSTEM',NULL,'/admin/listings',1,'2026-12-13 04:47:12'),(116,2,'⚠️ Cảnh báo tin giá cao bất thường cần duyệt','Sinh viên Dương Hoài Phong (Người bán STU) vừa đăng tin #70 \"Laptop Gaming cũ giá bất thường (Demo 3-in-1)\" (15.500.000 đ) đang chờ kiểm duyệt.','SYSTEM',NULL,'/moderator/listings',0,'2026-12-13 04:47:12'),(117,4,'Tin đăng của bạn đã được duyệt!','Tin đăng \"Máy tính khoa học Casio fx-580VN X (Demo 3-in-1)\" đã được Ban Kiểm Duyệt STU duyệt và đang hiển thị công khai trên sàn.','SYSTEM',NULL,'/my-listings',0,'2026-12-13 04:48:09'),(118,4,'Tin đăng bị từ chối kiểm duyệt','Tin đăng \"Laptop Gaming cũ giá bất thường (Demo 3-in-1)\" đã bị từ chối kiểm duyệt. Lý do: Mức giá quá cao / bất thường so với đồ dùng cũ sinh viên STU','WARNING',NULL,'/my-listings',0,'2026-12-13 04:48:20'),(119,4,'Bạn nhận được đánh giá mới từ bạn học STU','Hà Thiên Phúc (Người mua STU) đã đánh giá 5★ cho giao dịch vừa hoàn tất.','SYSTEM',NULL,'/profile',0,'2026-12-13 04:51:33'),(120,1,'Có báo cáo vi phạm mới cần xử lý','Hà Thiên Phúc (Người mua STU) vừa báo cáo LISTING #55 với lý do SPAM.','WARNING',NULL,'/moderator/reports',1,'2026-12-13 04:52:06'),(121,2,'Có báo cáo vi phạm mới cần xử lý','Hà Thiên Phúc (Người mua STU) vừa báo cáo LISTING #55 với lý do SPAM.','WARNING',NULL,'/moderator/reports',0,'2026-12-13 04:52:06'),(122,1,'Có báo cáo vi phạm mới cần xử lý','Hà Thiên Phúc (Người mua STU) vừa báo cáo LISTING #66 với lý do FRAUD_SCAM.','WARNING',NULL,'/moderator/reports',1,'2026-12-13 04:53:51'),(123,2,'Có báo cáo vi phạm mới cần xử lý','Hà Thiên Phúc (Người mua STU) vừa báo cáo LISTING #66 với lý do FRAUD_SCAM.','WARNING',NULL,'/moderator/reports',0,'2026-12-13 04:53:51'),(124,3,'Báo cáo vi phạm của bạn đã được cập nhật','Ban Kiểm Duyệt STU đã cập nhật báo cáo #13 (RESOLVED). Ghi chú: Đã đối chiếu ảnh bằng chứng: tạm gỡ tin #66 theo quy chế STU.','SYSTEM',NULL,'/notifications',0,'2026-12-13 04:54:34'),(125,3,'Báo cáo vi phạm của bạn đã được cập nhật','Ban Kiểm Duyệt STU đã cập nhật báo cáo #12 (DISMISSED). Ghi chú: Không đủ căn cứ vi phạm trên tin #55, bác bỏ hồ sơ.','SYSTEM',NULL,'/notifications',1,'2026-12-13 04:54:45'),(126,8,'Tài khoản đã được MỞ KHÓA','Quản trị viên đã kích hoạt lại tài khoản của bạn. Bạn có thể tiếp tục sử dụng đầy đủ chức năng của Sàn.','SYSTEM',NULL,'/',0,'2026-12-13 04:56:42'),(127,8,'Tài khoản của bạn đã bị KHÓA','Quản trị viên đã khóa tài khoản của bạn do vi phạm quy chế STU. Toàn bộ tin đăng đã bị ẩn và quyền giao dịch bị đình chỉ.','SYSTEM',NULL,'/profile',0,'2026-12-13 04:56:54'),(128,8,'Tài khoản đã được MỞ KHÓA','Quản trị viên đã kích hoạt lại tài khoản của bạn. Bạn có thể tiếp tục sử dụng đầy đủ chức năng của Sàn.','SYSTEM',NULL,'/',0,'2026-12-13 04:57:09'),(129,3,'Trạng thái tin đăng đã cập nhật','Tin đăng \"Laptop Gaming ASUS ROG Strix G15 SV STU\" vừa được cập nhật sang trạng thái HIDDEN. Lý do: Vi Phạm','SYSTEM',NULL,'/my-listings',0,'2026-12-13 09:36:28'),(130,1,'⚠️ Cảnh báo tin giá cao bất thường cần duyệt','Sinh viên Hà Thiên Phúc (Người mua STU) vừa đăng tin #71 \"abclhlkihiuhiuhiuhiughi;hiuhliug\" (10.000.000 đ) đang chờ kiểm duyệt.','SYSTEM',NULL,'/admin/listings',1,'2026-12-13 11:17:17'),(131,2,'⚠️ Cảnh báo tin giá cao bất thường cần duyệt','Sinh viên Hà Thiên Phúc (Người mua STU) vừa đăng tin #71 \"abclhlkihiuhiuhiuhiughi;hiuhliug\" (10.000.000 đ) đang chờ kiểm duyệt.','SYSTEM',NULL,'/moderator/listings',0,'2026-12-13 11:17:17'),(132,3,'Tin đăng của bạn đã được duyệt!','Tin đăng \"abclhlkihiuhiuhiuhiughi;hiuhliug\" đã được Ban Kiểm Duyệt STU duyệt và đang hiển thị công khai trên sàn.','SYSTEM',NULL,'/my-listings',0,'2026-12-13 11:20:46'),(133,1,'Tin đăng mới cần kiểm duyệt','Sinh viên Hà Thiên Phúc (Người mua STU) vừa đăng tin #72 \"sadsdadashashdsashđ\" (50.000 đ) đang chờ kiểm duyệt.','SYSTEM',NULL,'/admin/listings',1,'2026-12-13 11:21:55'),(134,2,'Tin đăng mới cần kiểm duyệt','Sinh viên Hà Thiên Phúc (Người mua STU) vừa đăng tin #72 \"sadsdadashashdsashđ\" (50.000 đ) đang chờ kiểm duyệt.','SYSTEM',NULL,'/moderator/listings',0,'2026-12-13 11:21:55'),(135,3,'Tin đăng của bạn đã được duyệt!','Tin đăng \"sadsdadashashdsashđ\" đã được Ban Kiểm Duyệt STU duyệt và đang hiển thị công khai trên sàn.','SYSTEM',NULL,'/my-listings',1,'2026-12-13 11:22:10'),(136,1,'Có báo cáo vi phạm mới cần xử lý','Hà Thiên Phúc (Người mua STU) vừa báo cáo LISTING #4 với lý do SPAM.','WARNING',NULL,'/moderator/reports',1,'2026-12-13 11:57:19'),(137,2,'Có báo cáo vi phạm mới cần xử lý','Hà Thiên Phúc (Người mua STU) vừa báo cáo LISTING #4 với lý do SPAM.','WARNING',NULL,'/moderator/reports',0,'2026-12-13 11:57:19'),(138,4,'Tin đăng của bạn đã bị gỡ do vi phạm quy chế STU','Tin đăng \"Thước chữ T và bảng vẽ A3 ngành Xây dựng / Kiến trúc\" đã bị Ban Kiểm Duyệt STU gỡ khỏi sàn theo hồ sơ báo cáo #14. Lý do: Bài đăng vi phạm quy chế sàn STU, đã tạm gỡ hiển thị.','WARNING',NULL,'/my-listings',0,'2026-12-13 12:01:08'),(139,3,'Báo cáo vi phạm của bạn đã được cập nhật','Ban Kiểm Duyệt STU đã cập nhật báo cáo #14 (RESOLVED). Ghi chú: Bài đăng vi phạm quy chế sàn STU, đã tạm gỡ hiển thị.','SYSTEM',NULL,'/notifications',1,'2026-12-13 12:01:08'),(140,1,'Có báo cáo vi phạm mới cần xử lý','Hà Thiên Phúc (Người mua STU) vừa báo cáo LISTING #34 với lý do PROHIBITED_GOODS.','WARNING',NULL,'/moderator/reports',1,'2026-12-13 12:02:32'),(141,2,'Có báo cáo vi phạm mới cần xử lý','Hà Thiên Phúc (Người mua STU) vừa báo cáo LISTING #34 với lý do PROHIBITED_GOODS.','WARNING',NULL,'/moderator/reports',0,'2026-12-13 12:02:32'),(142,4,'Tin đăng của bạn đã bị gỡ do vi phạm quy chế STU','Tin đăng \"Lập Trình Ứng Dụng Cơ Sở Dữ Liệu\" đã bị Ban Kiểm Duyệt STU gỡ khỏi sàn theo hồ sơ báo cáo #15. Lý do: Bài đăng vi phạm quy chế sàn STU, đã tạm gỡ hiển thị.','WARNING',NULL,'/my-listings',0,'2026-12-13 12:03:30'),(143,3,'Báo cáo vi phạm của bạn đã được cập nhật','Ban Kiểm Duyệt STU đã cập nhật báo cáo #15 (RESOLVED). Ghi chú: Bài đăng vi phạm quy chế sàn STU, đã tạm gỡ hiển thị.','SYSTEM',NULL,'/notifications',1,'2026-12-13 12:03:30'),(144,1,'Có báo cáo vi phạm mới cần xử lý','Hà Thiên Phúc (Người mua STU) vừa báo cáo LISTING #55 với lý do OFFENSIVE_CONTENT.','WARNING',NULL,'/moderator/reports',1,'2026-12-13 12:14:08'),(145,2,'Có báo cáo vi phạm mới cần xử lý','Hà Thiên Phúc (Người mua STU) vừa báo cáo LISTING #55 với lý do OFFENSIVE_CONTENT.','WARNING',NULL,'/moderator/reports',0,'2026-12-13 12:14:08'),(146,4,'Tin đăng của bạn đã bị gỡ do vi phạm quy chế STU','Tin đăng \"Bảng vẽ kỹ thuật A2 kèm bao da quai xách STU\" đã bị Ban Kiểm Duyệt STU gỡ khỏi sàn theo hồ sơ báo cáo #16. Lý do: Gỡ bài đăng \"Bảng vẽ kỹ thuật A2 kèm bao da quai xách STU\" do vi phạm quy chế sàn STU.','WARNING',NULL,'/my-listings',0,'2026-12-13 14:39:42'),(147,3,'Báo cáo vi phạm của bạn đã được cập nhật','Ban Kiểm Duyệt STU đã cập nhật báo cáo #16 (RESOLVED). Ghi chú: Gỡ bài đăng \"Bảng vẽ kỹ thuật A2 kèm bao da quai xách STU\" do vi phạm quy chế sàn STU.','SYSTEM',NULL,'/notifications',1,'2026-12-13 14:39:42'),(148,3,'Kích hoạt gói Đẩy tin nổi bật STU','Hóa đơn INV-STU-403756: Gói \"Gói Đẩy Tin Nổi Bật 7 Ngày\" (15.000 đ / 7 ngày) cho tin \"sadsdadashashdsashđ\" đã được kích hoạt.','SYSTEM',NULL,'/my-listings',0,'2026-12-17 09:06:43'),(149,12,'Chào mừng gia nhập STU Marketplace!','Tài khoản sinh viên STU của bạn đã được khởi tạo thành công. Vui lòng tải ảnh thẻ sinh viên để Ban Kiểm Duyệt xác minh tài khoản.','SYSTEM',NULL,'/verify-student',0,'2026-12-17 17:34:42');
/*!40000 ALTER TABLE `notifications` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `reviews`
--

DROP TABLE IF EXISTS `reviews`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `reviews` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `reviewer_id` bigint unsigned NOT NULL COMMENT 'Logical reference to Identity Service',
  `reviewee_id` bigint unsigned NOT NULL COMMENT 'Logical reference to Identity Service',
  `transaction_id` bigint unsigned NOT NULL COMMENT 'Logical reference to Transaction Service',
  `rating` int NOT NULL COMMENT 'Rating scale 1 to 5 stars',
  `comment` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_reviewer_transaction` (`reviewer_id`,`transaction_id`),
  KEY `idx_reviews_reviewee` (`reviewee_id`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `reviews`
--

LOCK TABLES `reviews` WRITE;
/*!40000 ALTER TABLE `reviews` DISABLE KEYS */;
INSERT INTO `reviews` VALUES (1,3,4,3,5,'Giao dịch nhanh chóng, đồ dùng đúng mô tả và đối tác rất thân thiện!','2026-11-17 16:18:45'),(4,4,3,1,5,'Giao dịch nhanh chóng, đồ dùng đúng mô tả và đối tác rất thân thiện!','2026-12-09 19:09:26'),(6,3,4,1,5,'Bạn Phong rất đúng giờ tại Sảnh A STU, giáo trình đẹp đúng mô tả, giao dịch cực kỳ uy tín!','2026-12-13 04:51:33');
/*!40000 ALTER TABLE `reviews` ENABLE KEYS */;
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

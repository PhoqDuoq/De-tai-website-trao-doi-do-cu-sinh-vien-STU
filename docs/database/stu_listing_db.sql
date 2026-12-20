-- MySQL dump 10.13  Distrib 8.0.21, for Win64 (x86_64)
--
-- Host: 127.0.0.1    Database: stu_listing_db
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
-- Current Database: `stu_listing_db`
--

CREATE DATABASE /*!32312 IF NOT EXISTS*/ `stu_listing_db` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci */ /*!80016 DEFAULT ENCRYPTION='N' */;

USE `stu_listing_db`;

--
-- Table structure for table `categories`
--

DROP TABLE IF EXISTS `categories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `categories` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `parent_id` int unsigned DEFAULT NULL,
  `name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `icon_url` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sort_order` int NOT NULL DEFAULT '0',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `slug` (`slug`),
  KEY `fk_category_parent` (`parent_id`),
  KEY `idx_category_active` (`is_active`,`sort_order`),
  CONSTRAINT `fk_category_parent` FOREIGN KEY (`parent_id`) REFERENCES `categories` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=18 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `categories`
--

LOCK TABLES `categories` WRITE;
/*!40000 ALTER TABLE `categories` DISABLE KEYS */;
INSERT INTO `categories` VALUES (1,NULL,'Sách & Giáo trình STU','sach-giao-trinh-stu',NULL,1,1,'2026-11-17 14:34:42'),(2,NULL,'Điện tử & Phụ kiện máy tính','dien-tu-may-tinh',NULL,2,1,'2026-11-17 14:34:42'),(3,NULL,'Dụng cụ vẽ & Mô hình đồ án','dung-cu-ve-mo-hinh',NULL,3,1,'2026-11-17 14:34:42'),(4,NULL,'Kit thực hành & Arduino/ESP32','kit-thuc-hanh-arduino',NULL,4,1,'2026-11-17 14:34:42'),(5,NULL,'Đồ dùng học tập & Máy tính Casio','do-dung-hoc-tap',NULL,5,1,'2026-11-17 14:34:42'),(6,NULL,'Đồ gia dụng phòng trọ','do-gia-dung-tro',NULL,6,1,'2026-11-17 14:34:42'),(7,NULL,'Phương tiện đi lại (Xe máy/Xe đạp)','phuong-tien-di-lai',NULL,7,1,'2026-11-17 14:34:42');
/*!40000 ALTER TABLE `categories` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `listing_images`
--

DROP TABLE IF EXISTS `listing_images`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `listing_images` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `listing_id` bigint unsigned NOT NULL,
  `image_url` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `display_order` int NOT NULL DEFAULT '0',
  `is_primary` tinyint(1) NOT NULL DEFAULT '0',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_images_listing_order` (`listing_id`,`display_order`),
  CONSTRAINT `fk_images_listing` FOREIGN KEY (`listing_id`) REFERENCES `listings` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=121 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `listing_images`
--

LOCK TABLES `listing_images` WRITE;
/*!40000 ALTER TABLE `listing_images` DISABLE KEYS */;
INSERT INTO `listing_images` VALUES (1,1,'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600&auto=format&fit=crop&q=80',0,1,'2026-11-17 14:47:22'),(2,2,'https://images.unsplash.com/photo-1518770660439-4636190af475?w=600&auto=format&fit=crop&q=80',0,1,'2026-11-17 14:47:22'),(3,3,'https://images.unsplash.com/photo-1594980596870-8aa52a78d8cd?w=600&auto=format&fit=crop&q=80',0,1,'2026-11-17 14:47:22'),(4,4,'https://images.unsplash.com/photo-1513542789411-b6a5d4f31634?w=600&auto=format&fit=crop&q=80',0,1,'2026-11-17 14:47:22'),(5,5,'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600&auto=format&fit=crop&q=80',0,1,'2026-11-17 14:49:04'),(79,43,'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600&auto=format&fit=crop&q=80',0,1,'2026-11-17 15:15:06'),(90,46,'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600',0,1,'2026-11-22 07:50:58'),(91,47,'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600&auto=format&fit=crop&q=80',0,1,'2026-11-23 13:44:15'),(92,48,'https://images.unsplash.com/photo-1581291518857-4e27b48ff24e?w=600&auto=format&fit=crop&q=80',0,1,'2026-11-23 13:44:15'),(93,49,'https://images.unsplash.com/photo-1594980596870-8aa52a78d8cd?w=600&auto=format&fit=crop&q=80',0,1,'2026-11-23 13:44:15'),(94,50,'https://images.unsplash.com/photo-1615663245857-ac93bb7c39e7?w=600&auto=format&fit=crop&q=80',0,1,'2026-11-23 13:44:15'),(96,52,'https://images.unsplash.com/photo-1518770660439-4636190af475?w=600&auto=format&fit=crop&q=80',0,1,'2026-11-24 17:37:06'),(97,53,'https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=600&auto=format&fit=crop&q=80',0,1,'2026-11-24 17:37:06'),(98,54,'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=600&auto=format&fit=crop&q=80',0,1,'2026-11-24 17:37:06'),(99,55,'https://images.unsplash.com/photo-1513364776144-60967b0f800f?w=600&auto=format&fit=crop&q=80',0,1,'2026-11-24 17:37:06'),(100,56,'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?w=600&auto=format&fit=crop&q=80',0,1,'2026-11-24 17:37:06'),(101,57,'https://images.unsplash.com/photo-1544233726-9f1d2b27be8b?w=600&auto=format&fit=crop&q=80',0,1,'2026-11-24 17:37:06'),(102,6,'https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?w=600&auto=format&fit=crop&q=80',0,1,'2026-12-02 13:58:05'),(103,34,'https://images.unsplash.com/photo-1532012197267-da84d127e765?w=600&auto=format&fit=crop&q=80',0,1,'2026-12-02 13:58:05'),(104,44,'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=600&auto=format&fit=crop&q=80',0,1,'2026-12-02 13:58:05'),(105,45,'https://images.unsplash.com/photo-1509228468518-180dd4864904?w=600&auto=format&fit=crop&q=80',0,1,'2026-12-02 13:58:05'),(113,65,'http://localhost:8080/api/v1/uploads/listings/1796790954186_fb75ba47_image.jpg',0,1,'2026-12-09 04:35:54'),(114,66,'http://localhost:8080/api/v1/uploads/listings/1796833444359_594844ff_san_pham_demo_stu.png',0,1,'2026-12-09 16:24:04'),(119,71,'http://localhost:8080/api/v1/uploads/listings/1797160637528_a9d7c88f_S_____ho_t___ng.drawio.png',0,1,'2026-12-13 11:17:17'),(120,72,'http://localhost:8080/api/v1/uploads/listings/1797160915360_4de3563b_Use_Case_Chi_Ti_t.drawio.png',0,1,'2026-12-13 11:21:55');
/*!40000 ALTER TABLE `listing_images` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `listings`
--

DROP TABLE IF EXISTS `listings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `listings` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `seller_id` bigint unsigned NOT NULL COMMENT 'Logical reference to Identity Service (stu_identity_db.users.id)',
  `category_id` int unsigned NOT NULL,
  `title` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `price` decimal(12,2) NOT NULL DEFAULT '0.00' COMMENT '0 for giveaway or barter exchange',
  `item_condition` enum('BRAND_NEW','LIKE_NEW','USED_GOOD','USED_FAIR') COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('DRAFT','PENDING_APPROVAL','ACTIVE','RESERVED','TRADING','SOLD','EXCHANGED','REJECTED','HIDDEN') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING_APPROVAL',
  `is_boosted` tinyint(1) NOT NULL DEFAULT '0',
  `boosted_until` timestamp NULL DEFAULT NULL,
  `view_count` int unsigned NOT NULL DEFAULT '0',
  `location_notes` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'E.g., STU Campus Building A, Canteen',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_listing_seller` (`seller_id`),
  KEY `idx_listing_category_status` (`category_id`,`status`),
  KEY `idx_listing_boosted` (`is_boosted`,`boosted_until`),
  FULLTEXT KEY `idx_listing_fts` (`title`,`description`),
  CONSTRAINT `fk_listing_category` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=73 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `listings`
--

LOCK TABLES `listings` WRITE;
/*!40000 ALTER TABLE `listings` DISABLE KEYS */;
INSERT INTO `listings` VALUES (1,3,1,'Giáo trình Lập trình Web & Ứng dụng STU','Sách photo đẹp bìa kiếng, kèm tài liệu ôn thi cuối kỳ bộ môn CNTT.',35000.00,'LIKE_NEW','ACTIVE',1,NULL,14,'Sảnh A - Tòa nhà Trung tâm STU','2026-11-17 14:47:22','2026-12-17 14:00:32'),(2,4,4,'Kit thực hành Arduino Uno R3 + Cảm biến IoT','Kit thí nghiệm vi điều khiển dùng cho môn Kỹ thuật số, đủ dây cắm và board test.',120000.00,'LIKE_NEW','SOLD',0,NULL,2,'Xưởng thực hành Điện - Điện tử STU','2026-11-17 14:47:22','2026-12-10 18:08:01'),(3,3,5,'Máy tính khoa học Casio fx-580VN X','Chính hãng Bitex, còn nguyên tem bảo hành, dùng tốt cho các môn Toán cao cấp & Vật lý.',350000.00,'BRAND_NEW','ACTIVE',0,NULL,0,'Căn tin trường STU (Khu B)','2026-11-17 14:47:22','2026-11-17 14:47:22'),(4,4,3,'Thước chữ T và bảng vẽ A3 ngành Xây dựng / Kiến trúc','Dành cho các bạn K22, K23 học môn Vẽ kỹ thuật, tặng kèm bộ chì 2B-6B.',80000.00,'USED_GOOD','HIDDEN',0,NULL,6,'Thư viện tầng 3 - Tòa nhà A','2026-11-17 14:47:22','2026-12-13 12:01:08'),(5,3,1,'Sách Giáo trình Lập trình Web STU (Mới 99%)','Sách bài tập và lý thuyết Lập trình Web mới 99%, có sẵn ghi chú đề cương ôn tập cuối kỳ của bộ môn CNTT STU.',40000.00,'LIKE_NEW','ACTIVE',0,NULL,0,'Khuôn viên trường Đại học Công Nghệ Sài Gòn (STU)','2026-11-17 14:49:04','2026-12-02 13:58:05'),(6,4,3,'Đồ án chuyên ngành','Tài liệu tham khảo đồ án chuyên ngành Khoa CNTT STU, đóng gáy xoắn rõ nét kèm sơ đồ tham khảo.\n\n[Địa điểm hẹn gặp tại STU: Căn tin trường STU (Khu B)]',60000.00,'BRAND_NEW','ACTIVE',0,NULL,0,'Căn tin trường STU (Khu B) • Thỏa thuận linh hoạt qua Chat','2026-11-17 14:53:50','2026-12-02 13:58:05'),(34,4,1,'Lập Trình Ứng Dụng Cơ Sở Dữ Liệu','Giáo trình và bài tập thực hành Lập trình Ứng dụng Cơ sở dữ liệu (SQL Server & MySQL) dành cho sinh viên CNTT STU.\n\n[Địa điểm hẹn gặp tại STU: Sảnh A - Tòa nhà Trung tâm STU]',100000.00,'USED_GOOD','HIDDEN',0,NULL,2,'Sảnh A - Tòa nhà Trung tâm STU • Giờ ra chơi giữa ca (09h15 hoặc 14h45)','2026-11-17 15:00:17','2026-12-13 12:03:30'),(43,3,1,'Sách Lập trình Hướng đối tượng Java STU','Sách Lập trình Hướng đối tượng Java còn mới 95%, đầy đủ bài tập thực hành phòng máy trường STU.',30000.00,'LIKE_NEW','ACTIVE',0,NULL,0,'Khuôn viên trường Đại học Công Nghệ Sài Gòn (STU)','2026-11-17 15:15:06','2026-12-02 13:58:05'),(44,4,1,'Lập Trình Window','Tài liệu học tập môn Lập trình Windows (C# WinForms / WPF) cho sinh viên STU, kèm bài tập mẫu.\n\n[Địa điểm hẹn gặp tại STU: Sảnh A - Tòa nhà Trung tâm STU]',100000.00,'BRAND_NEW','ACTIVE',0,NULL,2,'Sảnh A - Tòa nhà Trung tâm STU • Các buổi sáng (07h00 - 11h30)','2026-11-17 15:16:24','2026-12-09 19:08:49'),(45,6,1,'Giáo Trình Toán A1','Sản phẩm rất chất lượng\n\n[Địa điểm hẹn gặp tại STU: Sảnh A - Tòa nhà Trung tâm STU]',50000.00,'LIKE_NEW','REJECTED',0,NULL,0,'Khuôn viên trường Đại học Công Nghệ Sài Gòn (STU)','2026-11-18 03:22:50','2026-12-09 18:58:12'),(46,3,2,'Laptop Gaming ASUS ROG Strix G15 SV STU','Máy dùng làm đồ án tốt nghiệp CNTT STU, hoạt động ổn định.',12500000.00,'LIKE_NEW','HIDDEN',0,NULL,0,'Khuôn viên trường Đại học Công Nghệ Sài Gòn (STU)','2026-11-22 07:50:58','2026-12-13 09:36:28'),(47,7,1,'Giáo trình Cấu trúc dữ liệu & Giải thuật STU (bản in rõ nét)','Sách giáo trình môn Cấu trúc dữ liệu khoa CNTT STU, có highlight các phần quan trọng cho kỳ thi, còn rất mới.',45000.00,'LIKE_NEW','HIDDEN',0,NULL,15,'Thư viện STU - Tầng 2 Tòa A • Giờ ra chơi giữa ca (09h15 hoặc 14h45)','2026-11-23 13:44:15','2026-12-10 18:13:51'),(48,7,3,'Bộ thước chữ T và compa chuyên dụng Khoa Xây dựng / Kiến trúc','Thước dài 80cm làm đồ án môn vẽ kỹ thuật xây dựng, compa inox chuẩn kỹ thuật, ít dùng.',80000.00,'USED_GOOD','HIDDEN',0,NULL,15,'Sảnh A - Tòa nhà Trung tâm STU • Buổi chiều 13h00 - 17h00','2026-11-23 13:44:15','2026-12-10 18:13:51'),(49,7,5,'Máy tính khoa học Casio fx-580VN X (Chính hãng Bitex)','Máy tính Casio fx-580VN X dùng thi trắc nghiệm Toán và Lý, còn nguyên tem chống giả Bitex, phím bấm nhạy.',350000.00,'LIKE_NEW','TRADING',0,NULL,15,'Căn tin STU - Khu B • Sau giờ học từ 17h00','2026-11-23 13:44:15','2026-11-24 17:34:18'),(50,7,2,'Chuột không dây Logitech M331 Silent cho Laptop','Chuột click êm không ồn trong thư viện và phòng học, dùng pin AA tiết kiệm, đã trao đổi thành công.',120000.00,'LIKE_NEW','SOLD',0,NULL,15,'Bàn ghế đá Sân trường STU • Thỏa thuận linh hoạt qua Chat','2026-11-23 13:44:15','2026-12-02 13:58:05'),(52,4,4,'Bộ kit Raspberry Pi 4 Model B (RAM 4GB) + Nguồn 5V Type-C','Dùng hoàn thành đồ án môn Hệ thống nhúng & IoT khoa CNTT STU, hoạt động ổn định, tặng kèm thẻ nhớ SanDisk 32GB.',1350000.00,'LIKE_NEW','ACTIVE',0,NULL,36,'Xưởng thực hành Điện - Điện tử STU • Sau giờ học từ 17h00','2026-11-24 17:37:06','2026-12-17 16:34:20'),(53,3,2,'Bàn phím cơ DareU EK87 Tenkeyless (Brown Switch gõ êm)','Bàn phím cơ DareU EK87 switch nâu không ồn, phù hợp học code và làm đồ án đêm trong ký túc xá/phòng trọ.',280000.00,'USED_GOOD','ACTIVE',0,NULL,26,'Sảnh A - Tòa nhà Trung tâm STU • Giờ ra chơi giữa ca (09h15 hoặc 14h45)','2026-11-24 17:37:06','2026-12-09 19:10:02'),(54,5,4,'Đồng hồ vạn năng kim Sanwa YX-360TRF chính hãng','Dùng đo điện áp, điện trở cho các môn thực hành cơ sở kỹ thuật điện, kim đo chuẩn xác, còn dây đo zin.',320000.00,'LIKE_NEW','HIDDEN',0,NULL,24,'Xưởng thực hành Điện - Điện tử STU • Buổi sáng (07h00 - 11h30)','2026-11-24 17:37:06','2026-12-10 18:13:27'),(55,4,3,'Bảng vẽ kỹ thuật A2 kèm bao da quai xách STU','Bảng vẽ cơ khí và kiến trúc gỗ ép chống cong vênh, kích thước A2 tiêu chuẩn, tiện mang đi học các ca thực hành.',150000.00,'USED_GOOD','HIDDEN',0,NULL,39,'Thư viện STU - Tầng 2 Tòa A • Buổi chiều (13h00 - 17h00)','2026-11-24 17:37:06','2026-12-13 14:39:42'),(56,3,1,'Combo sách Luyện thi TOEIC Economy 1000 RC + LC (Bản dịch STU)','Bộ sách photo rõ chữ ôn chuẩn đầu ra tiếng Anh B1 của trường STU, có sẵn ghi chú mẹo làm bài Part 5 & 7.',75000.00,'LIKE_NEW','ACTIVE',0,NULL,29,'Căn tin STU - Khu B • Thỏa thuận linh hoạt qua Chat','2026-11-24 17:37:06','2026-12-13 11:30:43'),(57,5,6,'Nồi cơm điện mini Lock&Lock 0.8L cho sinh viên trọ','Nồi cơm điện nhỏ gọn chống dính tốt, nấu nhanh 20 phút cho 1-2 bạn sinh viên trọ quanh khu Cao Lỗ Quận 8.',210000.00,'USED_GOOD','HIDDEN',0,NULL,30,'Bàn ghế đá Sân trường STU • Sau giờ học từ 17h00','2026-11-24 17:37:06','2026-12-10 18:13:27'),(65,7,1,'Lập trình web','Giáo trình\n\n[Địa điểm hẹn gặp tại STU: Thư viện tầng 3 - Tòa nhà A • Khung giờ: Sau giờ học (từ 17h00 trở đi)]',10000000.00,'LIKE_NEW','REJECTED',0,NULL,2,'Thư viện tầng 3 - Tòa nhà A • Sau giờ học (từ 17h00 trở đi)','2026-12-09 04:35:54','2026-12-17 12:38:30'),(66,4,5,'Đèn bàn học chống cận Rạng Đông LED kèm bảng giá STU','Đèn bàn học chống cận Rạng Đông LED còn mới 95%, ánh sáng vàng bảo vệ mắt, kèm bảng giá phụ kiện thay thế. Giao dịch trực tiếp tại Sảnh A STU.\n\n[Địa điểm hẹn gặp tại STU: Sảnh A - Tòa nhà Trung tâm STU • Khung giờ: Thỏa thuận linh hoạt qua Chat] (Có fix nhẹ cho SV K24-K26)',145000.00,'LIKE_NEW','HIDDEN',1,'2026-12-16 19:07:17',8,'Sảnh A - Tòa nhà Trung tâm STU • Thỏa thuận linh hoạt qua Chat','2026-12-09 16:24:04','2026-12-17 14:00:20'),(71,3,3,'abclhlkihiuhiuhiuhiughi;hiuhliug','iluhlnhkhuhiuhliugjhvygyugulgyyufuy6fuyfukfk\n\n[Địa điểm hẹn gặp tại STU: Sảnh A - Tòa nhà Trung tâm STU • Khung giờ: Sau giờ học (từ 17h00 trở đi)]',10000000.00,'BRAND_NEW','HIDDEN',0,NULL,0,'Sảnh A - Tòa nhà Trung tâm STU • Sau giờ học (từ 17h00 trở đi)','2026-12-13 11:17:17','2026-12-17 14:00:20'),(72,3,6,'sadsdadashashdsashđ','adsadsasdgasdgasdgasdgasd\n\n[Địa điểm hẹn gặp tại STU: Sân bóng rổ / Sân thể thao STU • Khung giờ: Các ngày thứ 3 - 5 - 7]',50000.00,'USED_GOOD','HIDDEN',1,'2026-12-24 09:06:43',0,'Sân bóng rổ / Sân thể thao STU • Các ngày thứ 3 - 5 - 7','2026-12-13 11:21:55','2026-12-17 14:00:20');
/*!40000 ALTER TABLE `listings` ENABLE KEYS */;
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

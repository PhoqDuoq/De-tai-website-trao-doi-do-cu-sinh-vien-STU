-- MySQL dump 10.13  Distrib 8.0.21, for Win64 (x86_64)
--
-- Host: 127.0.0.1    Database: stu_transaction_db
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
-- Current Database: `stu_transaction_db`
--

CREATE DATABASE /*!32312 IF NOT EXISTS*/ `stu_transaction_db` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci */ /*!80016 DEFAULT ENCRYPTION='N' */;

USE `stu_transaction_db`;

--
-- Table structure for table `transaction_timeline`
--

DROP TABLE IF EXISTS `transaction_timeline`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `transaction_timeline` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `transaction_id` bigint unsigned NOT NULL,
  `status` enum('REQUESTED','ACCEPTED','CONFIRMED','COMPLETED','CANCELLED','DISPUTED') COLLATE utf8mb4_unicode_ci NOT NULL,
  `note` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `actor_id` bigint unsigned NOT NULL COMMENT 'Logical reference to Identity Service',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_timeline_trans` (`transaction_id`),
  CONSTRAINT `fk_timeline_transaction` FOREIGN KEY (`transaction_id`) REFERENCES `transactions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `transaction_timeline`
--

LOCK TABLES `transaction_timeline` WRITE;
/*!40000 ALTER TABLE `transaction_timeline` DISABLE KEYS */;
INSERT INTO `transaction_timeline` VALUES (1,1,'REQUESTED','Hà Thiên Phúc gửi đề nghị hẹn gặp tại Sảnh A - STU',3,'2026-11-19 00:00:00'),(2,1,'ACCEPTED','Dương Hoài Phong đồng ý lịch hẹn gặp',4,'2026-11-19 01:30:00'),(3,1,'COMPLETED','Hai bên đã gặp kiểm tra sách và hoàn tất trao đổi tại Sảnh A STU',3,'2026-11-19 20:00:00'),(4,2,'REQUESTED','Hà Thiên Phúc gửi đề nghị hẹn gặp xem Kit Arduino tại Xưởng Điện - Điện tử STU',3,'2026-11-23 20:15:00'),(5,2,'ACCEPTED','Dương Hoài Phong xác nhận lịch hẹn tại Xưởng thực hành STU',4,'2026-11-23 21:00:00'),(7,2,'COMPLETED','Hà Thiên Phúc xác nhận đã hoàn tất trao đổi trực tiếp tại STU',3,'2026-12-10 18:01:59');
/*!40000 ALTER TABLE `transaction_timeline` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `transactions`
--

DROP TABLE IF EXISTS `transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `transactions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `transaction_code` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Human-readable code, e.g., TX-20261114-A8F2',
  `listing_id` bigint unsigned NOT NULL COMMENT 'Logical reference to Listing Service',
  `buyer_id` bigint unsigned NOT NULL COMMENT 'Logical reference to Identity Service',
  `seller_id` bigint unsigned NOT NULL COMMENT 'Logical reference to Identity Service',
  `agreed_price` decimal(12,2) NOT NULL DEFAULT '0.00' COMMENT 'Agreed price for in-person settlement',
  `transaction_type` enum('BUY_SELL','EXCHANGE','GIVEAWAY') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'BUY_SELL',
  `meeting_location` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'E.g., STU Canteen, Building A Lobby',
  `meeting_time` timestamp NULL DEFAULT NULL COMMENT 'Agreed schedule to meet on campus',
  `status` enum('REQUESTED','ACCEPTED','CONFIRMED','COMPLETED','CANCELLED','DISPUTED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'REQUESTED',
  `cancel_reason` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `transaction_code` (`transaction_code`),
  KEY `idx_trans_buyer` (`buyer_id`),
  KEY `idx_trans_seller` (`seller_id`),
  KEY `idx_trans_listing` (`listing_id`),
  KEY `idx_trans_status` (`status`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `transactions`
--

LOCK TABLES `transactions` WRITE;
/*!40000 ALTER TABLE `transactions` DISABLE KEYS */;
INSERT INTO `transactions` VALUES (1,'TX-STU-2026-001',1,3,4,35000.00,'BUY_SELL','Sảnh A - Tòa nhà Trung tâm STU','2026-11-20 02:30:00','COMPLETED',NULL,'2026-11-19 07:00:00','2026-11-20 03:00:00'),(2,'TX-STU-2026-002',2,3,4,120000.00,'BUY_SELL','Xưởng thực hành Điện - Điện tử STU','2026-11-26 07:45:00','COMPLETED',NULL,'2026-11-24 03:15:00','2026-12-10 18:01:59');
/*!40000 ALTER TABLE `transactions` ENABLE KEYS */;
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

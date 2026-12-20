-- MySQL dump 10.13  Distrib 8.0.21, for Win64 (x86_64)
--
-- Host: 127.0.0.1    Database: stu_billing_db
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
-- Current Database: `stu_billing_db`
--

CREATE DATABASE /*!32312 IF NOT EXISTS*/ `stu_billing_db` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci */ /*!80016 DEFAULT ENCRYPTION='N' */;

USE `stu_billing_db`;

--
-- Table structure for table `fee_packages`
--

DROP TABLE IF EXISTS `fee_packages`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `fee_packages` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `package_code` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'E.g., BOOST_3_DAYS, VIP_BADGE_7_DAYS',
  `name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `price` decimal(10,2) NOT NULL,
  `duration_days` int NOT NULL DEFAULT '3',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `package_code` (`package_code`),
  KEY `idx_packages_active` (`is_active`)
) ENGINE=InnoDB AUTO_INCREMENT=10 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `fee_packages`
--

LOCK TABLES `fee_packages` WRITE;
/*!40000 ALTER TABLE `fee_packages` DISABLE KEYS */;
INSERT INTO `fee_packages` VALUES (1,'FREE_STANDARD','Gói Sinh viên Tiêu chuẩn','Đăng tin miễn phí không giới hạn',0.00,30,1,'2026-11-17 14:34:42'),(2,'BOOST_3_DAYS','Gói Đẩy Tin Nổi Bật 3 Ngày','Ghim ưu tiên đầu danh mục',10000.00,3,1,'2026-11-17 14:34:42'),(3,'BOOST_7_DAYS','Gói Đẩy Tin Nổi Bật 7 Ngày','Ghim trang chủ STU Market 7 ngày',15000.00,7,1,'2026-11-17 14:34:42');
/*!40000 ALTER TABLE `fee_packages` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `invoices`
--

DROP TABLE IF EXISTS `invoices`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `invoices` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `invoice_code` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'E.g., INV-20261114-9912',
  `user_id` bigint unsigned NOT NULL COMMENT 'Logical reference to Identity Service (seller paying fee)',
  `listing_id` bigint unsigned NOT NULL COMMENT 'Logical reference to Listing Service (item receiving boost)',
  `package_id` int unsigned NOT NULL,
  `amount` decimal(10,2) NOT NULL,
  `status` enum('PENDING','PAID','EXPIRED','FAILED','REFUNDED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `paid_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `invoice_code` (`invoice_code`),
  KEY `fk_invoices_package` (`package_id`),
  KEY `idx_invoices_user` (`user_id`),
  KEY `idx_invoices_listing` (`listing_id`),
  KEY `idx_invoices_status` (`status`),
  CONSTRAINT `fk_invoices_package` FOREIGN KEY (`package_id`) REFERENCES `fee_packages` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `invoices`
--

LOCK TABLES `invoices` WRITE;
/*!40000 ALTER TABLE `invoices` DISABLE KEYS */;
INSERT INTO `invoices` VALUES (1,'INV-825327',3,1,1,15000.00,'PAID','2026-11-17 15:37:05','2026-11-17 15:37:05'),(2,'INV-914205',4,2,2,10000.00,'PAID','2026-11-16 03:54:46','2026-11-16 03:54:46'),(3,'INV-439281',3,3,3,15000.00,'PAID','2026-11-17 03:54:46','2026-11-17 03:54:46'),(4,'INV-192847',4,4,2,10000.00,'PAID','2026-11-17 15:54:46','2026-11-17 15:54:46'),(5,'INV-556712',3,1,3,15000.00,'PAID','2026-11-18 01:54:46','2026-11-18 01:54:46'),(6,'INV-773129',4,2,2,10000.00,'PENDING','2026-11-18 03:54:46',NULL),(7,'INV-274478',3,1,1,15000.00,'PAID','2026-11-22 17:41:14','2026-11-22 17:41:14'),(8,'INV-STU-183044',4,66,1,0.00,'PAID','2026-12-09 19:06:23','2026-12-09 19:06:23'),(9,'INV-STU-198172',4,66,2,10000.00,'PAID','2026-12-09 19:06:38','2026-12-09 19:06:38'),(10,'INV-STU-198218',4,66,2,10000.00,'PAID','2026-12-09 19:06:38','2026-12-09 19:06:38'),(11,'INV-STU-237050',4,66,3,15000.00,'PAID','2026-12-09 19:07:17','2026-12-09 19:07:17'),(12,'INV-STU-403756',3,72,3,15000.00,'PAID','2026-12-17 09:06:43','2026-12-17 09:06:43');
/*!40000 ALTER TABLE `invoices` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `payment_transactions`
--

DROP TABLE IF EXISTS `payment_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `payment_transactions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `invoice_id` bigint unsigned NOT NULL,
  `gateway_provider` enum('VNPAY','MOMO','BANK_TRANSFER') COLLATE utf8mb4_unicode_ci NOT NULL,
  `gateway_txn_ref` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `gateway_response_code` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `amount` decimal(10,2) NOT NULL,
  `status` enum('SUCCESS','FAILED','PENDING') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `callback_payload` json DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `gateway_txn_ref` (`gateway_txn_ref`),
  KEY `idx_payments_invoice` (`invoice_id`),
  KEY `idx_payments_status` (`status`),
  CONSTRAINT `fk_payments_invoice` FOREIGN KEY (`invoice_id`) REFERENCES `invoices` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `payment_transactions`
--

LOCK TABLES `payment_transactions` WRITE;
/*!40000 ALTER TABLE `payment_transactions` DISABLE KEYS */;
/*!40000 ALTER TABLE `payment_transactions` ENABLE KEYS */;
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

-- MySQL dump 10.13  Distrib 8.0.21, for Win64 (x86_64)
--
-- Host: 127.0.0.1    Database: stu_identity_db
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
-- Current Database: `stu_identity_db`
--

CREATE DATABASE /*!32312 IF NOT EXISTS*/ `stu_identity_db` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci */ /*!80016 DEFAULT ENCRYPTION='N' */;

USE `stu_identity_db`;

--
-- Table structure for table `audit_logs`
--

DROP TABLE IF EXISTS `audit_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `audit_logs` (
  `id` int NOT NULL AUTO_INCREMENT,
  `actor_id` int NOT NULL,
  `actor_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `actor_role` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `action` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `target_type` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `target_id` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `details` text COLLATE utf8mb4_unicode_ci,
  `ip_address` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT '127.0.0.1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=106 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `audit_logs`
--

LOCK TABLES `audit_logs` WRITE;
/*!40000 ALTER TABLE `audit_logs` DISABLE KEYS */;
INSERT INTO `audit_logs` VALUES (1,1,'Quản Trị Viên STU','ADMIN','SYSTEM_INIT','SYSTEM','GATEWAY','Khởi tạo hệ thống hệ thống STU Market trên cổng 8080','127.0.0.1','2026-11-15 03:54:46'),(2,2,'Kiểm Duyệt Viên STU','MODERATOR','VERIFY_STUDENT','USER_VERIFICATION','3','Phê duyệt thẻ sinh viên MSSV DH52201229 (Hà Thiên Phúc - Khoa CNTT)','192.168.1.15','2026-11-16 03:54:46'),(3,2,'Kiểm Duyệt Viên STU','MODERATOR','APPROVE_LISTING','LISTING','1','Duyệt bài đăng: Giáo trình Lập trình Web & Ứng dụng STU','192.168.1.15','2026-11-16 03:54:46'),(4,1,'Quản Trị Viên STU','ADMIN','UPDATE_PACKAGE','BILLING','BOOST_7_DAYS','Cập nhật giá niêm yết gói Đẩy tin nổi bật 7 ngày thành 15.000 VNĐ','127.0.0.1','2026-11-17 03:54:46'),(5,2,'Kiểm Duyệt Viên STU','MODERATOR','VERIFY_STUDENT','USER_VERIFICATION','4','Phê duyệt thẻ sinh viên MSSV DH52201205 (Dương Hoài Phong - Khoa Điện tử)','192.168.1.20','2026-11-17 09:54:46'),(6,1,'Quản Trị Viên STU','ADMIN','LOCK_USER','USER','5','Khóa tài khoản sinh viên vi phạm quy chế bán đồ cấm trong trường STU','127.0.0.1','2026-11-17 23:54:46'),(7,1,'Quản Trị Viên STU','ADMIN','ADD_CATEGORY','CATEGORY','7','Bổ sung danh mục: Phương tiện đi lại (Xe máy/Xe đạp SV)','127.0.0.1','2026-11-18 01:54:46'),(8,3,'Hà Thiên Phúc','STUDENT','ABNORMAL_PRICE_ALERT','LISTING','46','Cảnh báo tin đăng có mức giá bất thường (12.500.000 đ): \"Laptop Gaming ASUS ROG Strix G15 SV STU\" - cần Admin kiểm duyệt kỹ.','127.0.0.1','2026-11-22 07:50:58'),(9,1,'Quản Trị Viên STU','ADMIN','APPROVE_LISTING','LISTING','46','Quản Trị Viên STU (ADMIN): Phê duyệt hiển thị tin đăng #46: \"Laptop Gaming ASUS ROG Strix G15 SV STU\" (12.500.000 đ)','127.0.0.1','2026-11-22 07:53:43'),(10,1,'Quản Trị Viên STU','ADMIN','APPROVE_LISTING','LISTING','13','Quản Trị Viên STU (ADMIN): Phê duyệt hiển thị tin đăng #13: \"Đồ án chuyên ngành\" (60.000 đ)','127.0.0.1','2026-11-22 07:56:09'),(11,1,'Quản Trị Viên STU','ADMIN','APPROVE_LISTING','LISTING','12','Quản Trị Viên STU (ADMIN): Phê duyệt hiển thị tin đăng #12: \"Đồ án chuyên ngành\" (60.000 đ)','127.0.0.1','2026-11-22 07:56:12'),(12,1,'Quản Trị Viên STU','ADMIN','REJECT_LISTING','LISTING','46','Quản Trị Viên STU (ADMIN): Từ chối tin đăng #46: \"Laptop Gaming ASUS ROG Strix G15 SV STU\" - Lý do: Sản phẩm thuộc danh mục hàng cấm / không phù hợp quy chế trường STU','127.0.0.1','2026-11-22 07:56:19'),(29,1,'Quản Trị Viên STU','ADMIN','APPROVE_LISTING','LISTING','48','Quản Trị Viên STU (ADMIN): Phê duyệt hiển thị tin đăng #48: \"Bộ thước chữ T và compa chuyên dụng Khoa Xây dựng / Kiến trúc\" (80.000 đ)','127.0.0.1','2026-12-04 18:29:40'),(30,7,'Nguyễn Trung Hậu','STUDENT','ABNORMAL_PRICE_ALERT','LISTING','65','Cảnh báo tin đăng có mức giá bất thường (10.000.000 đ): \"Lập trình web\" - cần Admin kiểm duyệt kỹ.','127.0.0.1','2026-12-09 04:35:54'),(31,1,'Quản Trị Viên STU','ADMIN','REJECT_LISTING','LISTING','65','Quản Trị Viên STU (ADMIN): Từ chối tin đăng #65: \"Lập trình web\" - Lý do: Mức giá quá cao / bất thường so với đồ dùng cũ sinh viên STU','127.0.0.1','2026-12-09 04:36:37'),(32,2,'Kiểm Duyệt Viên STU','MODERATOR','VERIFY_STUDENT','USER_VERIFICATION','18','Kiểm Duyệt Viên STU cập nhật hồ sơ xác minh SV Nguyễn Minh Khôi (DH52209876) thành APPROVED: Đã đối chiếu đúng họ tên, MSSV DH52209876 và ảnh thẻ SV STU','127.0.0.1','2026-12-09 05:05:09'),(33,2,'Kiểm Duyệt Viên STU','MODERATOR','REJECT_VERIFICATION','USER_VERIFICATION','19','Kiểm Duyệt Viên STU cập nhật hồ sơ xác minh SV Nguyễn Trung Hiếu (DH52200685) thành REJECTED: Đăng hình không hợp lệ','127.0.0.1','2026-12-09 05:08:28'),(34,2,'Kiểm Duyệt Viên STU','MODERATOR','REJECT_VERIFICATION','USER_VERIFICATION','20','Kiểm Duyệt Viên STU cập nhật hồ sơ xác minh SV Lâm Bảo Tồn (DH52201111) thành REJECTED','127.0.0.1','2026-12-09 05:10:40'),(35,1,'Quản Trị Viên STU','ADMIN','APPROVE_LISTING','LISTING','66','Quản Trị Viên STU (ADMIN): Phê duyệt hiển thị tin đăng #66: \"Bảng giá & Đèn bàn học chống cận Rạng Đông LED (Demo)\" (145.000 đ)','127.0.0.1','2026-12-09 16:25:29'),(36,1,'Quản Trị Viên STU','ADMIN','LOCK_USER','USER','8','Khóa tài khoản người dùng #8 (Sinh Viên STU Mới) và tự động ẩn toàn bộ tin đăng đang hoạt động.','127.0.0.1','2026-12-09 16:26:45'),(37,1,'Quản Trị Viên STU','ADMIN','UNLOCK_USER','USER','8','Mở khóa tài khoản người dùng #8 (Sinh Viên STU Mới) và khôi phục các tin đăng đã ẩn.','127.0.0.1','2026-12-09 16:26:46'),(38,1,'Quản Trị Viên STU','ADMIN','ADD_CATEGORY','CATEGORY','12','Thêm danh mục hàng hóa mới: \"Phụ kiện thuyết trình Demo\" (slug: phu-kien-thuyet-trinh-demo)','127.0.0.1','2026-12-09 16:27:16'),(39,1,'Quản Trị Viên STU','ADMIN','DELETE_CATEGORY','CATEGORY','12','Xóa danh mục hàng hóa #12 (\"Phụ kiện thuyết trình Demo\")','127.0.0.1','2026-12-09 16:27:22'),(40,4,'Dương Hoài Phong','STUDENT','ABNORMAL_PRICE_ALERT','LISTING','68','Cảnh báo tin đăng có mức giá bất thường (15.500.000 đ): \"Laptop Gaming cũ giá bất thường (Demo Từ chối SĐCN)\" - cần Admin kiểm duyệt kỹ.','127.0.0.1','2026-12-09 18:49:46'),(41,1,'Quản Trị Viên STU','ADMIN','APPROVE_LISTING','LISTING','67','Quản Trị Viên STU (ADMIN): Phê duyệt hiển thị tin đăng #67: \"Máy tính khoa học Casio fx-580VN X (Demo SĐCN)\" (260.000 đ)','127.0.0.1','2026-12-09 18:50:57'),(42,1,'Quản Trị Viên STU','ADMIN','REJECT_LISTING','LISTING','68','Quản Trị Viên STU (ADMIN): Từ chối tin đăng #68: \"Laptop Gaming cũ giá bất thường (Demo Từ chối SĐCN)\" - Lý do: Mức giá quá cao / bất thường so với đồ dùng cũ sinh viên STU','127.0.0.1','2026-12-09 18:51:12'),(43,1,'Quản Trị Viên STU','ADMIN','ADD_CATEGORY','CATEGORY','14','Thêm danh mục hàng hóa mới: \"Thiết bị thuyết trình Demo\" (slug: thiet-bi-thuyet-trinh-demo)','127.0.0.1','2026-12-09 18:53:38'),(44,1,'Quản Trị Viên STU','ADMIN','UPDATE_CATEGORY','CATEGORY','14','Cập nhật thông tin danh mục #14 thành \"Thiết bị thuyết trình STU (Đã sửa)\" (slug: thiet-bi-thuyet-trinh-demo)','127.0.0.1','2026-12-09 18:54:04'),(45,1,'Quản Trị Viên STU','ADMIN','TOGGLE_CATEGORY_STATUS','CATEGORY','14','Ẩn danh mục #14 (\"Thiết bị thuyết trình STU (Đã sửa)\")','127.0.0.1','2026-12-09 18:54:13'),(46,1,'Quản Trị Viên STU','ADMIN','TOGGLE_CATEGORY_STATUS','CATEGORY','14','Hiển thị danh mục #14 (\"Thiết bị thuyết trình STU (Đã sửa)\")','127.0.0.1','2026-12-09 18:54:15'),(47,1,'Quản Trị Viên STU','ADMIN','DELETE_CATEGORY','CATEGORY','14','Xóa danh mục hàng hóa #14 (\"Thiết bị thuyết trình STU (Đã sửa)\")','127.0.0.1','2026-12-09 18:54:16'),(48,1,'Quản Trị Viên STU','ADMIN','CHANGE_ROLE','USER','8','Cập nhật vai trò người dùng #8 (Sinh Viên STU Mới) từ STUDENT thành MODERATOR','127.0.0.1','2026-12-09 18:54:37'),(49,1,'Quản Trị Viên STU','ADMIN','CHANGE_ROLE','USER','8','Cập nhật vai trò người dùng #8 (Sinh Viên STU Mới) từ MODERATOR thành STUDENT','127.0.0.1','2026-12-09 18:54:39'),(50,1,'Quản Trị Viên STU','ADMIN','LOCK_USER','USER','8','Khóa tài khoản người dùng #8 (Sinh Viên STU Mới) và tự động ẩn toàn bộ tin đăng đang hoạt động.','127.0.0.1','2026-12-09 18:54:46'),(51,1,'Quản Trị Viên STU','ADMIN','UNLOCK_USER','USER','8','Mở khóa tài khoản người dùng #8 (Sinh Viên STU Mới) và khôi phục các tin đăng đã ẩn.','127.0.0.1','2026-12-09 18:54:55'),(52,1,'Quản Trị Viên STU','ADMIN','ADD_BILLING_PACKAGE','BILLING','8','Tạo gói phí niêm yết mới: \"Gói Đẩy Tin Demo 1 Ngày\" (DEMO_VIP_1D) - 5.000 VNĐ / 1 ngày','127.0.0.1','2026-12-09 18:55:13'),(53,1,'Quản Trị Viên STU','ADMIN','UPDATE_BILLING_PACKAGE','BILLING','8','Cập nhật cấu hình gói phí #8 (\"Gói Đẩy Tin Demo 1 Ngày (Đã sửa)\") - 7.000 VNĐ / 1 ngày','127.0.0.1','2026-12-09 18:55:29'),(54,1,'Quản Trị Viên STU','ADMIN','DELETE_BILLING_PACKAGE','BILLING','8','Xóa gói phí #8 (\"Gói Đẩy Tin Demo 1 Ngày (Đã sửa)\" - DEMO_VIP_1D)','127.0.0.1','2026-12-09 18:55:37'),(57,1,'Quản Trị Viên STU','ADMIN','REJECT_LISTING','LISTING','45','Quản Trị Viên STU (ADMIN): Từ chối tin đăng #45: \"Giáo Trình Toán A1\" - Lý do: Sản phẩm thuộc danh mục hàng cấm / không phù hợp quy chế trường STU','127.0.0.1','2026-12-09 18:58:12'),(58,2,'Kiểm Duyệt Viên STU','MODERATOR','RESOLVE_REPORT_CONTENT_REMOVED','REPORT','7','Kiểm Duyệt Viên STU xử lý báo cáo #7: Đã xác minh báo cáo: hình ảnh chưa khớp mô tả, tạm gỡ tin #66 theo quy chế STU.','127.0.0.1','2026-12-10 17:55:56'),(59,1,'Quản Trị Viên STU','ADMIN','REJECT_LISTING','LISTING','46','Quản Trị Viên STU (ADMIN): Từ chối tin đăng #46: \"Laptop Gaming ASUS ROG Strix G15 SV STU\" - Lý do: Mô tả không đầy đủ tình trạng hoặc thông số kỹ thuật','127.0.0.1','2026-12-10 18:12:43'),(60,1,'Quản Trị Viên STU','ADMIN','TOGGLE_CATEGORY_STATUS','CATEGORY','7','Ẩn danh mục #7 (\"Phương tiện đi lại (Xe máy/Xe đạp)\")','127.0.0.1','2026-12-10 18:12:58'),(61,1,'Quản Trị Viên STU','ADMIN','LOCK_USER','USER','5','Khóa tài khoản người dùng #5 (Trần Minh Quân) và tự động ẩn toàn bộ tin đăng đang hoạt động.','127.0.0.1','2026-12-10 18:13:27'),(62,1,'Quản Trị Viên STU','ADMIN','LOCK_USER','USER','11','Khóa tài khoản người dùng #11 (Lâm Bảo Tồn) và tự động ẩn toàn bộ tin đăng đang hoạt động.','127.0.0.1','2026-12-10 18:13:43'),(63,1,'Quản Trị Viên STU','ADMIN','LOCK_USER','USER','10','Khóa tài khoản người dùng #10 (Nguyễn Minh Khôi) và tự động ẩn toàn bộ tin đăng đang hoạt động.','127.0.0.1','2026-12-10 18:13:46'),(64,1,'Quản Trị Viên STU','ADMIN','LOCK_USER','USER','9','Khóa tài khoản người dùng #9 (Nguyễn Trung Hiếu) và tự động ẩn toàn bộ tin đăng đang hoạt động.','127.0.0.1','2026-12-10 18:13:48'),(65,1,'Quản Trị Viên STU','ADMIN','LOCK_USER','USER','8','Khóa tài khoản người dùng #8 (Sinh Viên STU Mới) và tự động ẩn toàn bộ tin đăng đang hoạt động.','127.0.0.1','2026-12-10 18:13:50'),(66,1,'Quản Trị Viên STU','ADMIN','LOCK_USER','USER','7','Khóa tài khoản người dùng #7 (Nguyễn Trung Hậu) và tự động ẩn toàn bộ tin đăng đang hoạt động.','127.0.0.1','2026-12-10 18:13:51'),(67,4,'Dương Hoài Phong','STUDENT','ABNORMAL_PRICE_ALERT','LISTING','70','Cảnh báo tin đăng có mức giá bất thường (15.500.000 đ): \"Laptop Gaming cũ giá bất thường (Demo 3-in-1)\" - cần Admin kiểm duyệt kỹ.','127.0.0.1','2026-12-13 04:47:12'),(68,1,'Quản Trị Viên STU','ADMIN','APPROVE_LISTING','LISTING','69','Quản Trị Viên STU (ADMIN): Phê duyệt hiển thị tin đăng #69: \"Máy tính khoa học Casio fx-580VN X (Demo 3-in-1)\" (260.000 đ)','127.0.0.1','2026-12-13 04:48:09'),(69,1,'Quản Trị Viên STU','ADMIN','REJECT_LISTING','LISTING','70','Quản Trị Viên STU (ADMIN): Từ chối tin đăng #70: \"Laptop Gaming cũ giá bất thường (Demo 3-in-1)\" - Lý do: Mức giá quá cao / bất thường so với đồ dùng cũ sinh viên STU','127.0.0.1','2026-12-13 04:48:20'),(70,2,'Kiểm Duyệt Viên STU','MODERATOR','RESOLVE_REPORT_CONTENT_REMOVED','REPORT','13','Kiểm Duyệt Viên STU xử lý báo cáo #13: Đã đối chiếu ảnh bằng chứng: tạm gỡ tin #66 theo quy chế STU.','127.0.0.1','2026-12-13 04:54:34'),(71,2,'Kiểm Duyệt Viên STU','MODERATOR','RESOLVE_REPORT_NO_ACTION','REPORT','12','Kiểm Duyệt Viên STU xử lý báo cáo #12 (DISMISSED / NO_ACTION): Không đủ căn cứ vi phạm trên tin #55, bác bỏ hồ sơ.','127.0.0.1','2026-12-13 04:54:45'),(72,1,'Quản Trị Viên STU','ADMIN','CHANGE_ROLE','USER','8','Cập nhật vai trò người dùng #8 (Sinh Viên STU Mới) từ STUDENT thành MODERATOR','127.0.0.1','2026-12-13 04:56:39'),(73,1,'Quản Trị Viên STU','ADMIN','CHANGE_ROLE','USER','8','Cập nhật vai trò người dùng #8 (Sinh Viên STU Mới) từ MODERATOR thành STUDENT','127.0.0.1','2026-12-13 04:56:41'),(74,1,'Quản Trị Viên STU','ADMIN','UNLOCK_USER','USER','8','Mở khóa tài khoản người dùng #8 (Sinh Viên STU Mới) và khôi phục các tin đăng đã ẩn.','127.0.0.1','2026-12-13 04:56:42'),(75,1,'Quản Trị Viên STU','ADMIN','LOCK_USER','USER','8','Khóa tài khoản người dùng #8 (Sinh Viên STU Mới) và tự động ẩn toàn bộ tin đăng đang hoạt động.','127.0.0.1','2026-12-13 04:56:54'),(76,1,'Quản Trị Viên STU','ADMIN','UNLOCK_USER','USER','8','Mở khóa tài khoản người dùng #8 (Sinh Viên STU Mới) và khôi phục các tin đăng đã ẩn.','127.0.0.1','2026-12-13 04:57:09'),(77,1,'Quản Trị Viên STU','ADMIN','ADD_CATEGORY','CATEGORY','16','Thêm danh mục hàng hóa mới: \"Thiết bị thuyết trình Demo\" (slug: thiet-bi-thuyet-trinh-demo)','127.0.0.1','2026-12-13 04:57:31'),(78,1,'Quản Trị Viên STU','ADMIN','UPDATE_CATEGORY','CATEGORY','16','Cập nhật thông tin danh mục #16 thành \"Thiết bị thuyết trình STU (Đã sửa)\" (slug: thiet-bi-thuyet-trinh-demo)','127.0.0.1','2026-12-13 04:57:38'),(79,1,'Quản Trị Viên STU','ADMIN','TOGGLE_CATEGORY_STATUS','CATEGORY','16','Ẩn danh mục #16 (\"Thiết bị thuyết trình STU (Đã sửa)\")','127.0.0.1','2026-12-13 04:57:39'),(80,1,'Quản Trị Viên STU','ADMIN','TOGGLE_CATEGORY_STATUS','CATEGORY','16','Hiển thị danh mục #16 (\"Thiết bị thuyết trình STU (Đã sửa)\")','127.0.0.1','2026-12-13 04:57:41'),(81,1,'Quản Trị Viên STU','ADMIN','DELETE_CATEGORY','CATEGORY','16','Xóa danh mục hàng hóa #16 (\"Thiết bị thuyết trình STU (Đã sửa)\")','127.0.0.1','2026-12-13 04:57:42'),(82,1,'Quản Trị Viên STU','ADMIN','ADD_BILLING_PACKAGE','BILLING','9','Tạo gói phí niêm yết mới: \"Gói Đẩy Tin Demo 1 Ngày\" (DEMO_VIP_1D) - 5.000 VNĐ / 1 ngày','127.0.0.1','2026-12-13 04:58:07'),(83,1,'Quản Trị Viên STU','ADMIN','UPDATE_BILLING_PACKAGE','BILLING','9','Cập nhật cấu hình gói phí #9 (\"Gói Đẩy Tin Demo 1 Ngày (Đã sửa)\") - 7.000 VNĐ / 1 ngày','127.0.0.1','2026-12-13 04:58:10'),(84,1,'Quản Trị Viên STU','ADMIN','DELETE_BILLING_PACKAGE','BILLING','9','Xóa gói phí #9 (\"Gói Đẩy Tin Demo 1 Ngày (Đã sửa)\" - DEMO_VIP_1D)','127.0.0.1','2026-12-13 04:58:12'),(85,2,'Kiểm Duyệt Viên STU','MODERATOR','UPDATE_LISTING_STATUS','LISTING','46','Kiểm Duyệt Viên STU (MODERATOR): Chuyển trạng thái tin đăng #46 thành HIDDEN - Lý do: Vi Phạm','127.0.0.1','2026-12-13 09:36:28'),(86,3,'Hà Thiên Phúc','STUDENT','ABNORMAL_PRICE_ALERT','LISTING','71','Cảnh báo tin đăng có mức giá bất thường (10.000.000 đ): \"abclhlkihiuhiuhiuhiughi;hiuhliug\" - cần Admin kiểm duyệt kỹ.','127.0.0.1','2026-12-13 11:17:17'),(87,2,'Kiểm Duyệt Viên STU','MODERATOR','APPROVE_LISTING','LISTING','71','Kiểm Duyệt Viên STU (MODERATOR): Phê duyệt hiển thị tin đăng #71: \"abclhlkihiuhiuhiuhiughi;hiuhliug\" (10.000.000 đ)','127.0.0.1','2026-12-13 11:20:46'),(88,2,'Kiểm Duyệt Viên STU','MODERATOR','APPROVE_LISTING','LISTING','72','Kiểm Duyệt Viên STU (MODERATOR): Phê duyệt hiển thị tin đăng #72: \"sadsdadashashdsashđ\" (50.000 đ)','127.0.0.1','2026-12-13 11:22:10'),(89,2,'Kiểm Duyệt Viên STU','MODERATOR','RESOLVE_REPORT_CONTENT_REMOVED','REPORT','14','Kiểm Duyệt Viên STU xử lý báo cáo #14: Bài đăng vi phạm quy chế sàn STU, đã tạm gỡ hiển thị.','127.0.0.1','2026-12-13 12:01:08'),(90,2,'Kiểm Duyệt Viên STU','MODERATOR','RESOLVE_REPORT_CONTENT_REMOVED','REPORT','15','Kiểm Duyệt Viên STU xử lý báo cáo #15: Bài đăng vi phạm quy chế sàn STU, đã tạm gỡ hiển thị.','127.0.0.1','2026-12-13 12:03:30'),(93,2,'Kiểm Duyệt Viên STU','MODERATOR','RESOLVE_REPORT_CONTENT_REMOVED','REPORT','16','Kiểm Duyệt Viên STU xử lý báo cáo #16: Gỡ bài đăng \"Bảng vẽ kỹ thuật A2 kèm bao da quai xách STU\" do vi phạm quy chế sàn STU.','127.0.0.1','2026-12-13 14:39:42'),(100,1,'Quản Trị Viên STU','ADMIN','UPDATE_PACKAGE','BILLING','3','Cập nhật gói đẩy tin nổi bật 7 ngày (25.000 đ)','127.0.0.1','2026-12-17 08:10:00'),(101,1,'Quản Trị Viên STU','ADMIN','CHANGE_ROLE','USER','2','Cập nhật phân quyền kiểm duyệt viên cho tài khoản moderator@stu.edu.vn','127.0.0.1','2026-12-17 08:42:00'),(102,2,'Kiểm Duyệt Viên STU','MODERATOR','RESOLVE_REPORT','REPORT','16','Xử lý báo cáo #16: Gỡ tin đăng vi phạm quy định đăng bài STU','127.0.0.1','2026-12-17 09:15:00'),(103,2,'Kiểm Duyệt Viên STU','MODERATOR','APPROVE_LISTING','LISTING','56','Duyệt hiển thị tin đăng #56 (\"Combo sách Luyện thi TOEIC Economy 1000 RC + LC\")','127.0.0.1','2026-12-17 09:48:00'),(104,2,'Kiểm Duyệt Viên STU','MODERATOR','VERIFY_STUDENT','USER','10','Phê duyệt xác thực thẻ sinh viên Nguyễn Minh Khôi (DH52201482)','127.0.0.1','2026-12-17 10:20:00'),(105,1,'Quản Trị Viên STU','ADMIN','UPDATE_CATEGORY','CATEGORY','1','Cập nhật trạng thái hiển thị danh mục #1 (\"Sách & Giáo trình STU\")','127.0.0.1','2026-12-17 12:38:00');
/*!40000 ALTER TABLE `audit_logs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `password_reset_tokens`
--

DROP TABLE IF EXISTS `password_reset_tokens`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `password_reset_tokens` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `token` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `expires_at` timestamp NOT NULL,
  `used` tinyint(1) NOT NULL DEFAULT '0',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_reset_token` (`token`),
  KEY `idx_reset_user` (`user_id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `password_reset_tokens`
--

LOCK TABLES `password_reset_tokens` WRITE;
/*!40000 ALTER TABLE `password_reset_tokens` DISABLE KEYS */;
/*!40000 ALTER TABLE `password_reset_tokens` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `refresh_tokens`
--

DROP TABLE IF EXISTS `refresh_tokens`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `refresh_tokens` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `token_hash` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `expires_at` timestamp NOT NULL,
  `revoked` tinyint(1) NOT NULL DEFAULT '0',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `token_hash` (`token_hash`),
  KEY `fk_refresh_token_user` (`user_id`),
  KEY `idx_token_expires` (`expires_at`,`revoked`),
  CONSTRAINT `fk_refresh_token_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `refresh_tokens`
--

LOCK TABLES `refresh_tokens` WRITE;
/*!40000 ALTER TABLE `refresh_tokens` DISABLE KEYS */;
/*!40000 ALTER TABLE `refresh_tokens` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `user_verifications`
--

DROP TABLE IF EXISTS `user_verifications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_verifications` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `student_card_image_url` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `rejection_reason` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `verified_by` bigint unsigned DEFAULT NULL COMMENT 'Scalar reference to admin user id',
  `verified_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `fk_verification_user` (`user_id`),
  KEY `idx_verification_status` (`status`),
  CONSTRAINT `fk_verification_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=23 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `user_verifications`
--

LOCK TABLES `user_verifications` WRITE;
/*!40000 ALTER TABLE `user_verifications` DISABLE KEYS */;
INSERT INTO `user_verifications` VALUES (1,3,'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=300','APPROVED',NULL,NULL,NULL,'2026-11-22 06:48:28'),(2,4,'https://images.unsplash.com/photo-1517055729441-db3aab13588f?w=300','APPROVED',NULL,NULL,NULL,'2026-11-22 06:48:28'),(17,7,'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?w=300','APPROVED',NULL,2,'2026-12-02 13:58:05','2026-12-02 13:58:05'),(18,10,'http://localhost:8080/api/v1/uploads/verifications/1796792672634_3404fb90_the_sinh_vien_stu_demo.png','APPROVED',NULL,2,'2026-12-09 05:05:09','2026-12-09 05:04:40'),(19,9,'http://localhost:8080/api/v1/uploads/verifications/1796792831274_e8ff8990_20240830_en5n912zNt.webp','REJECTED','Đăng hình không hợp lệ',2,'2026-12-09 05:08:28','2026-12-09 05:07:12'),(20,11,'http://localhost:8080/api/v1/uploads/verifications/1796793021153_c0b3312b_images.jpg','REJECTED','Ảnh thẻ sinh viên chưa rõ nét',2,'2026-12-09 05:10:40','2026-12-09 05:10:22'),(22,12,'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?w=600','APPROVED',NULL,2,'2026-12-17 17:47:34','2026-12-17 17:47:34');
/*!40000 ALTER TABLE `user_verifications` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `student_id` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'STU Student code, e.g., DH52001234',
  `email` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `password_hash` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `full_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `phone_number` varchar(15) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `avatar_url` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `role` enum('STUDENT','MODERATOR','ADMIN') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'STUDENT',
  `status` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ACTIVE',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `faculty` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT 'Công nghệ Thông tin',
  `student_class` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT 'D22_TH01',
  `bio` text COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`),
  UNIQUE KEY `student_id` (`student_id`),
  KEY `idx_users_role` (`role`),
  KEY `idx_users_status` (`status`)
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES (1,'DH52100123','admin@stu.edu.vn','$2a$10$ohmBLdy758G46RLhqBvHB.b7D2f1hxKbK19KSMC8frTSkL/Rexrae','Quản Trị Viên STU','0901234567',NULL,'ADMIN','ACTIVE','2026-11-17 14:47:22','2026-12-20 07:15:33','Phòng Công tác Sinh viên / Quản trị','CB_STU',NULL),(2,'DH52100456','moderator@stu.edu.vn','$2a$10$ohmBLdy758G46RLhqBvHB.b7D2f1hxKbK19KSMC8frTSkL/Rexrae','Kiểm Duyệt Viên STU','0902345678',NULL,'MODERATOR','ACTIVE','2026-11-17 14:47:22','2026-12-20 07:15:33','Phòng Công tác Sinh viên / Quản trị','CB_STU',NULL),(3,'DH52201229','dh52201642@student.stu.edu.vn','$2a$10$63fkBkUVF.Us7nIV5djX.uNBBaqIpU8v8TZk5R8pXp.HidgpgZ7P.','Hà Thiên Phúc','0903456789',NULL,'STUDENT','ACTIVE','2026-11-17 14:47:22','2026-12-20 07:15:33','Công nghệ Thông tin','D22_TH01','Sinh viên Khoa CNTT - Trường ĐH Công nghệ Sài Gòn.'),(4,'DH52201205','dh52200413@student.stu.edu.vn','$2a$10$63fkBkUVF.Us7nIV5djX.uNBBaqIpU8v8TZk5R8pXp.HidgpgZ7P.','Dương Hoài Phong','0904567890',NULL,'STUDENT','ACTIVE','2026-11-17 14:47:22','2026-12-20 07:15:33','Công nghệ Thông tin','D22_TH01','Sinh viên Khoa CNTT - Trường ĐH Công nghệ Sài Gòn.'),(5,'DH52209999','dh52209999@student.stu.edu.vn','$2a$10$zygQrV3lZbobh2XrT7n8Zu/vTVGehtot7D4czfaHZsX5fanD.drRi','Trần Minh Quân','0909888777',NULL,'STUDENT','LOCKED','2026-11-18 03:14:48','2026-12-10 18:13:27','Điện - Điện tử','D22_DT01','Sinh viên Khoa Điện - Điện tử STU.'),(6,'DH52208888','dh52208888@student.stu.edu.vn','$2a$10$2p22iXkX.FyNGaphAHhkquJK3hHqE3JbNE8Ylwls8w46WI9jJBj92','Lê Hoàng Nam','0908112233',NULL,'STUDENT','LOCKED','2026-11-18 03:18:39','2026-11-18 03:37:44','Công nghệ Thông tin','D22_TH01',NULL),(7,'DH52201228','dh52201228@student.stu.edu.vn','$2a$10$DFNwcrkSxt8Y05.IHnqlTuoNAo8725cYwfCyUMwfGkgJ.D3tiqZju','Nguyễn Trung Hậu','0123456789',NULL,'STUDENT','LOCKED','2026-11-18 04:03:10','2026-12-10 18:13:51','Kỹ thuật Công trình','D22_XD01','Sinh viên Khoa Kỹ thuật Công trình STU.'),(8,'DH52201540','dh52793040@student.stu.edu.vn','$2a$10$vdY7Cpf13tqp8WRBSiba1.8THI7TFMV2wo3prJne3YG3OlRxvgFgu','Lê Minh Khang','0909888999',NULL,'STUDENT','ACTIVE','2026-11-22 08:02:34','2026-12-20 07:32:19','Công nghệ Thông tin','D22_TH01',NULL),(9,'DH52200685','dh52200685@student.stu.edu.vn','$2a$10$QCwyAOHk5RjofM7yGe2uOulObvlgcVTYOrhH1/U5bHtnJBIAX2efW','Nguyễn Trung Hiếu','0912388133',NULL,'STUDENT','LOCKED','2026-12-09 04:48:18','2026-12-10 18:13:48','Công nghệ Thông tin','D22_TH01',NULL),(10,'DH52209876','dh52209876@student.stu.edu.vn','$2a$10$EkR.5z71xpRtw04bK4Ft2en9a361Fg6dUy8xG9916HJCsa3.NDl3C','Nguyễn Minh Khôi','0938889876',NULL,'STUDENT','LOCKED','2026-12-09 05:04:14','2026-12-10 18:13:46','Công nghệ Thông tin','D22_TH01',NULL),(11,'DH52201111','dh52201111@student.stu.edu.vn','$2a$10$SqsI0nvuu.gqKdkAforpceOGLSlNb91pwpaZWH3TJ5.9Rp.XLWSFq','Lâm Bảo Tồn','0971327327',NULL,'STUDENT','LOCKED','2026-12-09 05:10:11','2026-12-10 18:13:43','Công nghệ Thông tin','D22_TH01',NULL),(12,'DH52201482','dh52201482@student.stu.edu.vn','$2a$10$TKvyic.1U7XVNq2BD8WlveVZjKHnCG91Q.ndwkwyuI9CnHbIay38W','Nguyễn Minh Khôi',NULL,NULL,'STUDENT','ACTIVE','2026-12-17 17:34:42','2026-12-17 17:34:42','Công nghệ Thông tin','D22_TH01',NULL);
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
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

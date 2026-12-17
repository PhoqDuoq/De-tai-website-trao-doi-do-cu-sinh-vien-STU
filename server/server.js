import express from 'express';
import cors from 'cors';
import mysql from 'mysql2/promise';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOADS_ROOT = path.join(__dirname, 'uploads');

for (const folder of ['listings', 'avatars', 'verifications', 'chat', 'reports']) {
  fs.mkdirSync(path.join(UPLOADS_ROOT, folder), { recursive: true });
}

const app = express();
const PORT = 8080;
const JWT_SECRET = 'STU_MARKETPLACE_SUPER_SECRET_KEY_2026';

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

// Database connection pool connecting to WampServer MySQL
const pool = mysql.createPool({
  host: '127.0.0.1',
  port: 3306,
  user: 'root',
  password: '',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

// Helper for standardized ApiResponse
function success(res, data = null, message = 'Success', code = 200) {
  return res.status(code).json({
    success: true,
    code,
    message,
    data,
    timestamp: new Date().toISOString(),
  });
}

function failure(res, message = 'Error', code = 400) {
  return res.status(code).json({
    success: false,
    code,
    message,
    data: null,
    timestamp: new Date().toISOString(),
  });
}

// Authentication Middleware (with demo-friendly fallback to Hà Thiên Phúc if unauthenticated)
// Authentication Middleware (with real-time lock status verification in MySQL)
async function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  let userId = null;
  let decodedUser = null;

  if (token) {
    try {
      decodedUser = jwt.verify(token, JWT_SECRET);
      userId = decodedUser.id;
    } catch (err) {
      return failure(res, 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.', 401);
    }
  } else {
    return failure(res, 'Chưa đăng nhập hoặc phiên làm việc đã kết thúc. Vui lòng đăng nhập để tiếp tục.', 401);
  }

  // Real-time check against stu_identity_db.users in MySQL
  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.email, u.full_name as fullName, u.student_id as studentCode,
              u.role, u.status,
              (SELECT status FROM stu_identity_db.user_verifications WHERE user_id = u.id ORDER BY id DESC LIMIT 1) as verificationStatus
       FROM stu_identity_db.users u
       WHERE u.id = ?`,
      [userId]
    );

    if (rows.length === 0) {
      return failure(res, 'Tài khoản người dùng không tồn tại trên hệ thống STU', 401);
    }

    const dbUser = rows[0];

    // Enforce lock status immediately
    if (dbUser.status === 'LOCKED' || dbUser.status === 'BANNED' || dbUser.status === 'SUSPENDED') {
      return failure(
        res,
        'Tài khoản STU của bạn đã bị KHÓA do vi phạm quy chế sàn. Mọi thao tác giao dịch, đăng bài và nhắn tin đã bị đình chỉ.',
        403
      );
    }

    req.user = {
      id: dbUser.id,
      email: dbUser.email,
      fullName: dbUser.fullName,
      studentCode: dbUser.studentCode,
      role: dbUser.role,
      roles: [dbUser.role],
      status: dbUser.status,
      verificationStatus: dbUser.verificationStatus || (dbUser.role === 'STUDENT' ? 'UNVERIFIED' : 'VERIFIED'),
    };
    next();
  } catch (dbErr) {
    console.error('authenticateToken DB check error:', dbErr);
    if (decodedUser) {
      req.user = decodedUser;
      return next();
    }
    return failure(res, 'Lỗi xác thực người dùng: ' + dbErr.message, 500);
  }
}

// Role-Based Access Control (RBAC) Middleware
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return failure(res, 'Chưa xác thực người dùng', 401);
    }
    const userRoles = req.user.roles || [req.user.role];
    const isAllowed = allowedRoles.some((role) => userRoles.includes(role));
    if (!isAllowed) {
      return failure(
        res,
        `Quyền truy cập bị từ chối: Tài khoản của bạn không có vai trò phù hợp (Yêu cầu: ${allowedRoles.join('/')})!`,
        403
      );
    }
    next();
  };
}

// Verified Student Guard Middleware (unverified STUDENT cannot buy, sell, negotiate or boost listings)
function requireVerifiedStudent(req, res, next) {
  if (!req.user) {
    return failure(res, 'Chưa xác thực người dùng', 401);
  }
  if (req.user.role === 'ADMIN' || req.user.role === 'MODERATOR') {
    return next();
  }
  const vs = String(req.user.verificationStatus || 'UNVERIFIED').toUpperCase();
  if (vs !== 'APPROVED' && vs !== 'VERIFIED') {
    return failure(
      res,
      'Tài khoản của bạn chưa được xác thực thẻ sinh viên STU! Vui lòng hoàn tất xác thực thẻ SV và chờ Ban Kiểm Duyệt phê duyệt trước khi đăng tin bán hoặc thực hiện giao dịch mua bán.',
      403
    );
  }
  return next();
}

// ==========================================
// 0. FILE UPLOAD & STATIC SERVING ENDPOINTS
// ==========================================
const ALLOWED_UPLOAD_FOLDERS = new Set(['listings', 'avatars', 'verifications', 'chat', 'reports']);

app.post('/api/v1/uploads/base64', authenticateToken, async (req, res) => {
  try {
    const { dataUrl, filename, fileName, folder = 'listings' } = req.body;
    const rawFileName = fileName || filename || 'image.jpg';
    const safeFolder = ALLOWED_UPLOAD_FOLDERS.has(folder) ? folder : 'listings';

    if (!dataUrl || typeof dataUrl !== 'string') {
      return failure(res, 'Vui lòng cung cấp dữ liệu hình ảnh hợp lệ', 400);
    }

    const matches = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp|gif));base64,(.+)$/i);
    if (!matches) {
      return failure(res, 'Định dạng ảnh không hợp lệ! Chỉ chấp nhận JPG, PNG, WEBP hoặc GIF.', 400);
    }

    const mimeType = matches[1].toLowerCase();
    const base64Data = matches[2];
    const buffer = Buffer.from(base64Data, 'base64');

    if (buffer.length > 5 * 1024 * 1024) {
      return failure(res, 'Kích thước hình ảnh vượt quá giới hạn 5MB.', 400);
    }

    const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : mimeType === 'image/gif' ? 'gif' : 'jpg';
    const baseName = path.basename(String(rawFileName).replace(/[^a-zA-Z0-9._-]/g, '_'), path.extname(String(rawFileName))) || 'upload';
    const finalName = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}_${baseName.slice(0, 30)}.${ext}`;
    const destPath = path.join(UPLOADS_ROOT, safeFolder, finalName);

    fs.writeFileSync(destPath, buffer);
    return success(res, { url: `/api/v1/uploads/${safeFolder}/${finalName}`, mimeType, size: buffer.length }, 'Tải ảnh lên thành công!', 201);
  } catch (err) {
    return failure(res, 'Lỗi khi lưu hình ảnh: ' + err.message, 500);
  }
});

app.get('/api/v1/uploads/:folder/:filename', (req, res) => {
  try {
    const { folder, filename } = req.params;
    if (!ALLOWED_UPLOAD_FOLDERS.has(folder)) {
      return res.status(404).end();
    }
    const safeName = path.basename(filename);
    const filePath = path.join(UPLOADS_ROOT, folder, safeName);
    if (!fs.existsSync(filePath)) {
      return res.status(404).end();
    }
    return res.sendFile(filePath);
  } catch (err) {
    return res.status(500).end();
  }
});

// Helper to record moderation audit logs in stu_moderation_db
async function recordModerationLog({ moderatorId, actionType, targetType, targetId, reason }) {
  try {
    await pool.query(
      `INSERT INTO stu_moderation_db.moderation_audit_logs (moderator_id, action_type, target_type, target_id, reason)
       VALUES (?, ?, ?, ?, ?)`,
      [moderatorId, actionType, targetType, Number(targetId) || 0, reason || null]
    );
  } catch (err) {
    console.warn('recordModerationLog warning:', err.message);
  }
}

// Helper to seed initial accounts
async function initDatabaseDefaults() {
  try {
    // 0. Ensure status & profile columns in stu_identity_db.users
    try {
      await pool.query('ALTER TABLE stu_identity_db.users MODIFY COLUMN status VARCHAR(50) NOT NULL DEFAULT "ACTIVE"');
    } catch (e) {}
    for (const alterSql of [
      "ALTER TABLE stu_identity_db.users ADD COLUMN faculty VARCHAR(100) NULL DEFAULT 'Công nghệ Thông tin'",
      "ALTER TABLE stu_identity_db.users ADD COLUMN student_class VARCHAR(50) NULL DEFAULT 'D22_TH01'",
      "ALTER TABLE stu_identity_db.users ADD COLUMN bio TEXT NULL",
      "ALTER TABLE stu_identity_db.user_verifications MODIFY COLUMN status VARCHAR(50) NOT NULL DEFAULT 'PENDING'",
      "ALTER TABLE stu_moderation_db.reports MODIFY COLUMN evidence_image_url VARCHAR(500) NULL",
    ]) {
      try { await pool.query(alterSql); } catch (e) {}
    }

    await pool.query(`
      CREATE TABLE IF NOT EXISTS stu_identity_db.password_reset_tokens (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        user_id BIGINT UNSIGNED NOT NULL,
        token VARCHAR(64) COLLATE utf8mb4_unicode_ci NOT NULL,
        expires_at TIMESTAMP NOT NULL,
        used TINYINT(1) NOT NULL DEFAULT '0',
        created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        UNIQUE KEY uk_reset_token (token),
        KEY idx_reset_user (user_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    const defaultPassword = await bcrypt.hash('Stu@123456', 10);
    const adminPassword = await bcrypt.hash('Admin@123456', 10);

    await pool.query(`
      INSERT INTO stu_identity_db.users (id, student_id, email, password_hash, full_name, phone_number, role, status)
      VALUES 
      (1, 'DH52100123', 'admin@stu.edu.vn', '${adminPassword}', 'Quản Trị Viên STU', '0901234567', 'ADMIN', 'ACTIVE'),
      (2, 'DH52100456', 'moderator@stu.edu.vn', '${adminPassword}', 'Kiểm Duyệt Viên STU', '0902345678', 'MODERATOR', 'ACTIVE'),
      (3, 'DH52201229', 'dh52201642@student.stu.edu.vn', '${defaultPassword}', 'Hà Thiên Phúc', '0903456789', 'STUDENT', 'ACTIVE'),
      (4, 'DH52201205', 'dh52200413@student.stu.edu.vn', '${defaultPassword}', 'Dương Hoài Phong', '0904567890', 'STUDENT', 'ACTIVE')
      ON DUPLICATE KEY UPDATE student_id = VALUES(student_id), full_name = VALUES(full_name), password_hash = VALUES(password_hash), role = VALUES(role), status = VALUES(status);
    `);

    // Ensure student verifications without creating duplicate rows on restart
    for (const [uid, img] of [
      [3, 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=300'],
      [4, 'https://images.unsplash.com/photo-1517055729441-db3aab13588f?w=300'],
    ]) {
      const [existingVerif] = await pool.query('SELECT id FROM stu_identity_db.user_verifications WHERE user_id = ? LIMIT 1', [uid]);
      if (existingVerif.length === 0) {
        await pool.query(
          `INSERT INTO stu_identity_db.user_verifications (user_id, student_card_image_url, status) VALUES (?, ?, 'APPROVED')`,
          [uid, img]
        );
      }
    }

    // 2. Sample listings in stu_listing_db
    const [rows] = await pool.query('SELECT count(*) as count FROM stu_listing_db.listings');
    if (rows[0].count === 0) {
      await pool.query(`
        INSERT INTO stu_listing_db.listings (id, seller_id, category_id, title, description, price, item_condition, status, location_notes)
        VALUES
        (1, 3, 1, 'Giáo trình Lập trình Web & Ứng dụng STU', 'Sách photo đẹp bìa kiếng, kèm tài liệu ôn thi cuối kỳ bộ môn CNTT.', 35000, 'LIKE_NEW', 'ACTIVE', 'Sảnh A - Tòa nhà Trung tâm STU'),
        (2, 4, 4, 'Kit thực hành Arduino Uno R3 + Cảm biến IoT', 'Kit thí nghiệm vi điều khiển dùng cho môn Kỹ thuật số, đủ dây cắm và board test.', 120000, 'LIKE_NEW', 'ACTIVE', 'Xưởng thực hành Điện - Điện tử STU'),
        (3, 3, 5, 'Máy tính khoa học Casio fx-580VN X', 'Chính hãng Bitex, còn nguyên tem bảo hành, dùng tốt cho các môn Toán cao cấp & Vật lý.', 350000, 'BRAND_NEW', 'ACTIVE', 'Căn tin trường STU (Khu B)'),
        (4, 4, 3, 'Thước chữ T và bảng vẽ A3 ngành Xây dựng / Kiến trúc', 'Dành cho các bạn K22, K23 học môn Vẽ kỹ thuật, tặng kèm bộ chì 2B-6B.', 80000, 'USED_GOOD', 'ACTIVE', 'Thư viện tầng 3 - Tòa nhà A');
      `);

      await pool.query(`
        INSERT INTO stu_listing_db.listing_images (listing_id, image_url, display_order, is_primary)
        VALUES
        (1, 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600&auto=format&fit=crop&q=80', 0, 1),
        (2, 'https://images.unsplash.com/photo-1517055729441-db3aab13588f?w=600&auto=format&fit=crop&q=80', 0, 1),
        (3, 'https://images.unsplash.com/photo-1594980596870-8aa52a78d8cd?w=600&auto=format&fit=crop&q=80', 0, 1),
        (4, 'https://images.unsplash.com/photo-1513542789411-b6a5d4f31634?w=600&auto=format&fit=crop&q=80', 0, 1);
      `);
    }
    // 3. Ensure Notifications Table in stu_interaction_db
    await pool.query(`
      CREATE TABLE IF NOT EXISTS stu_interaction_db.notifications (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        title VARCHAR(255) NOT NULL,
        content TEXT NOT NULL,
        type VARCHAR(50) DEFAULT 'SYSTEM',
        reference_id INT NULL,
        link_url VARCHAR(255) NULL,
        is_read TINYINT(1) DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    const [notifRows] = await pool.query('SELECT count(*) as count FROM stu_interaction_db.notifications');
    if (notifRows[0].count === 0) {
      await pool.query(`
        INSERT INTO stu_interaction_db.notifications (user_id, title, content, type, link_url, is_read, created_at)
        VALUES
        (3, 'Đề nghị hẹn gặp giao dịch mới', 'Lê Thảo Vy (DH52201456) đã gửi đề nghị hẹn gặp giao dịch cho món đồ \"Laptop Dell Latitude E5470\" tại Sảnh A lúc 14:30.', 'TRANSACTION', '/transactions', 0, NOW()),
        (3, 'Xác thực thẻ sinh viên STU thành công', 'Hồ sơ xác minh thẻ SV MSSV DH52201642 của bạn đã được Ban Cố Vấn trường STU phê duyệt chính thức.', 'VERIFICATION', '/profile', 0, DATE_SUB(NOW(), INTERVAL 1 HOUR)),
        (3, 'Tin nhắn trao đổi mới từ bạn học', 'Trần Hoài Phong (DH52100889) đã gửi tin nhắn: \"Còn đầy đủ mic rời với hộp luôn bạn ơi, mai 9h sáng mình có tiết ở khu C STU nè.\"', 'MESSAGE', '/messages', 0, DATE_SUB(NOW(), INTERVAL 3 HOUR)),
        (3, 'Kích hoạt gói Tin đăng nổi bật STU', 'Gói đẩy bài Trang chủ STU của bạn đã được kích hoạt thành công (thời hạn 7 ngày).', 'SYSTEM', '/my-listings', 1, DATE_SUB(NOW(), INTERVAL 1 DAY)),
        (3, 'Nhắc nhở an toàn từ Ban Cố vấn STU', 'Để tránh rủi ro, sinh viên STU vui lòng chỉ hẹn gặp và kiểm tra đồ dùng trực tiếp trong khuôn viên trường (180 Cao Lỗ).', 'SYSTEM', '/transactions', 1, DATE_SUB(NOW(), INTERVAL 2 DAY));
      `);
    }

    // 4. Ensure Audit Logs Table in stu_identity_db
    await pool.query(`
      CREATE TABLE IF NOT EXISTS stu_identity_db.audit_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        actor_id INT NOT NULL,
        actor_name VARCHAR(100) NOT NULL,
        actor_role VARCHAR(50) NOT NULL,
        action VARCHAR(100) NOT NULL,
        target_type VARCHAR(50) NOT NULL,
        target_id VARCHAR(100) NULL,
        details TEXT NULL,
        ip_address VARCHAR(50) DEFAULT '127.0.0.1',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    const [auditRows] = await pool.query('SELECT count(*) as count FROM stu_identity_db.audit_logs');
    if (auditRows[0].count === 0) {
      await pool.query(`
        INSERT INTO stu_identity_db.audit_logs (actor_id, actor_name, actor_role, action, target_type, target_id, details, ip_address, created_at)
        VALUES
        (1, 'Quản Trị Viên STU', 'ADMIN', 'SYSTEM_INIT', 'SYSTEM', 'GATEWAY', 'Khởi tạo hệ thống Microservices & API Gateway trên cổng 8080', '127.0.0.1', DATE_SUB(NOW(), INTERVAL 3 DAY)),
        (2, 'Kiểm Duyệt Viên STU', 'MODERATOR', 'VERIFY_STUDENT', 'USER_VERIFICATION', '3', 'Phê duyệt thẻ sinh viên MSSV DH52201642 (Hà Thiên Phúc - Khoa CNTT)', '192.168.1.15', DATE_SUB(NOW(), INTERVAL 2 DAY)),
        (2, 'Kiểm Duyệt Viên STU', 'MODERATOR', 'APPROVE_LISTING', 'LISTING', '1', 'Duyệt bài đăng: Giáo trình Lập trình Web & Ứng dụng STU', '192.168.1.15', DATE_SUB(NOW(), INTERVAL 2 DAY)),
        (1, 'Quản Trị Viên STU', 'ADMIN', 'UPDATE_PACKAGE', 'BILLING', 'BOOST_7_DAYS', 'Cập nhật giá niêm yết gói Đẩy tin nổi bật 7 ngày thành 15.000 VNĐ', '127.0.0.1', DATE_SUB(NOW(), INTERVAL 1 DAY)),
        (2, 'Kiểm Duyệt Viên STU', 'MODERATOR', 'VERIFY_STUDENT', 'USER_VERIFICATION', '4', 'Phê duyệt thẻ sinh viên MSSV DH52200413 (Dương Hoài Phong - Khoa Điện tử)', '192.168.1.20', DATE_SUB(NOW(), INTERVAL 18 HOUR)),
        (1, 'Quản Trị Viên STU', 'ADMIN', 'LOCK_USER', 'USER', '5', 'Khóa tài khoản sinh viên vi phạm quy chế bán đồ cấm trong trường STU', '127.0.0.1', DATE_SUB(NOW(), INTERVAL 4 HOUR)),
        (1, 'Quản Trị Viên STU', 'ADMIN', 'ADD_CATEGORY', 'CATEGORY', '7', 'Bổ sung danh mục: Phương tiện đi lại (Xe máy/Xe đạp SV)', '127.0.0.1', DATE_SUB(NOW(), INTERVAL 2 HOUR));
      `);
    }

    // 5. Ensure diverse sample invoices in stu_billing_db.invoices
    const [invCount] = await pool.query('SELECT count(*) as count FROM stu_billing_db.invoices');
    if (invCount[0].count <= 1) {
      await pool.query(`
        INSERT INTO stu_billing_db.invoices (invoice_code, user_id, listing_id, package_id, amount, status, created_at, paid_at)
        VALUES
        ('INV-914205', 4, 2, 2, 10000, 'PAID', DATE_SUB(NOW(), INTERVAL 2 DAY), DATE_SUB(NOW(), INTERVAL 2 DAY)),
        ('INV-439281', 3, 3, 3, 15000, 'PAID', DATE_SUB(NOW(), INTERVAL 1 DAY), DATE_SUB(NOW(), INTERVAL 1 DAY)),
        ('INV-192847', 4, 4, 2, 10000, 'PAID', DATE_SUB(NOW(), INTERVAL 12 HOUR), DATE_SUB(NOW(), INTERVAL 12 HOUR)),
        ('INV-556712', 3, 1, 3, 15000, 'PAID', DATE_SUB(NOW(), INTERVAL 2 HOUR), DATE_SUB(NOW(), INTERVAL 2 HOUR)),
        ('INV-773129', 4, 2, 2, 10000, 'PENDING', NOW(), NULL);
      `);
    }

    console.log('✅ CSDL MySQL trên WampServer đã được khởi tạo và kiểm tra thành công!');
  } catch (err) {
    console.error('Lỗi khởi tạo CSDL:', err.message);
  }
}

// ==========================================
// 1. AUTHENTICATION API ENDPOINTS
// ==========================================

// Register
app.post('/api/v1/auth/register', async (req, res) => {
  try {
    const { email, password, fullName, studentCode, phone } = req.body;

    if (!email || !password || !fullName) {
      return failure(res, 'Vui lòng điền đầy đủ Họ tên, Email và Mật khẩu', 400);
    }

    const trimmedEmail = (email || '').trim().toLowerCase();

    // RÀNG BUỘC EMAIL SINH VIÊN CHÍNH THỐNG:
    // Bắt buộc email đăng ký phải có đuôi trường (@student.stu.edu.vn hoặc @stu.edu.vn)
    // Chặn hoàn toàn các email cá nhân bên ngoài (@gmail.com, @yahoo.com,...)
    const isStuEmail = /^[\w.-]+@(student\.stu\.edu\.vn|stu\.edu\.vn)$/i.test(trimmedEmail);
    if (!isStuEmail) {
      return failure(
        res,
        'Email không hợp lệ! Bắt buộc phải sử dụng email sinh viên trường STU (@student.stu.edu.vn hoặc @stu.edu.vn). Hệ thống chặn mọi email cá nhân bên ngoài.',
        400
      );
    }

    // RÀNG BUỘC MÃ SỐ SINH VIÊN (MSSV):
    let finalStudentCode = null;
    if (studentCode && studentCode.trim()) {
      finalStudentCode = studentCode.trim().toUpperCase();
      if (!/^DH[0-9]{8}$/i.test(finalStudentCode) && !/^[A-Z0-9]{8,12}$/i.test(finalStudentCode)) {
        return failure(
          res,
          'Mã số sinh viên không hợp lệ! MSSV trường STU gồm đúng 10 ký tự (Ví dụ: DH52201642 hoặc DH52001234).',
          400
        );
      }
    }

    // Check existing email or studentCode
    const [existing] = await pool.query(
      'SELECT id, email, student_id FROM stu_identity_db.users WHERE email = ? OR (student_id = ? AND student_id IS NOT NULL)',
      [trimmedEmail, finalStudentCode || null]
    );

    if (existing.length > 0) {
      if (existing[0].email === trimmedEmail) {
        return failure(res, 'Email sinh viên này đã được đăng ký tài khoản trên hệ thống STU', 400);
      }
      return failure(res, 'Mã số sinh viên này đã được đăng ký tài khoản trên hệ thống STU', 400);
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      `INSERT INTO stu_identity_db.users (student_id, email, password_hash, full_name, phone_number, role, status)
       VALUES (?, ?, ?, ?, ?, 'STUDENT', 'ACTIVE')`,
      [finalStudentCode || null, trimmedEmail, passwordHash, fullName.trim(), phone ? phone.trim() : null]
    );

    const newUserId = result.insertId;

    // Welcome notification in Notification Center
    try {
      await pool.query(
        `INSERT INTO stu_interaction_db.notifications (user_id, title, content, type, link_url)
         VALUES (?, 'Chào mừng gia nhập STU Marketplace!', 'Tài khoản sinh viên STU của bạn đã được khởi tạo thành công. Vui lòng tải ảnh thẻ sinh viên để Ban Kiểm Duyệt xác minh tài khoản.', 'SYSTEM', '/verify-student')`,
        [newUserId]
      );
    } catch (e) {
      // ignore
    }

    const tokenPayload = {
      id: newUserId,
      email: trimmedEmail,
      fullName: fullName.trim(),
      studentCode: finalStudentCode || null,
      roles: ['STUDENT'],
      status: 'ACTIVE',
      verificationStatus: 'UNVERIFIED',
    };

    const accessToken = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: '7d' });
    const refreshToken = jwt.sign({ id: newUserId }, JWT_SECRET, { expiresIn: '30d' });

    return success(
      res,
      {
        accessToken,
        refreshToken,
        user: tokenPayload,
      },
      'Đăng ký tài khoản sinh viên STU thành công!',
      201
    );
  } catch (err) {
    console.error(err);
    return failure(res, 'Lỗi hệ thống khi đăng ký: ' + err.message, 500);
  }
});

// Login
app.post('/api/v1/auth/login', async (req, res) => {
  try {
    const { emailOrStudentCode, password } = req.body;
    const identifier = (emailOrStudentCode || '').trim();

    if (!identifier || !password) {
      return failure(res, 'Vui lòng nhập Email/MSSV và Mật khẩu');
    }

    const [users] = await pool.query(
      `SELECT u.*, v.status as verification_status 
       FROM stu_identity_db.users u
       LEFT JOIN stu_identity_db.user_verifications v ON u.id = v.user_id
       WHERE LOWER(u.email) = LOWER(?) OR UPPER(u.student_id) = UPPER(?)
       ORDER BY v.id DESC LIMIT 1`,
      [identifier, identifier]
    );

    if (users.length === 0) {
      return failure(res, 'Tài khoản không tồn tại trong hệ thống STU', 401);
    }

    const user = users[0];
    const isMatch = await bcrypt.compare(password, user.password_hash);

    if (!isMatch) {
      return failure(res, 'Mật khẩu không chính xác', 401);
    }

    if (user.status === 'LOCKED' || user.status === 'BANNED' || user.status === 'SUSPENDED') {
      return failure(
        res,
        'Tài khoản STU của bạn đã bị KHÓA do vi phạm quy chế sàn. Vui lòng liên hệ Quản trị viên hoặc Phòng Công tác Sinh viên STU.',
        403
      );
    }

    const tokenPayload = {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      studentCode: user.student_id,
      roles: [user.role],
      status: user.status,
      verificationStatus: user.verification_status || (user.role === 'STUDENT' ? 'UNVERIFIED' : 'VERIFIED'),
    };

    const accessToken = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: '7d' });
    const refreshToken = jwt.sign({ id: user.id }, JWT_SECRET, { expiresIn: '30d' });

    return success(res, {
      accessToken,
      refreshToken,
      user: tokenPayload,
    }, 'Đăng nhập thành công!');
  } catch (err) {
    console.error(err);
    return failure(res, 'Lỗi khi đăng nhập: ' + err.message, 500);
  }
});

// Helper to compute real user marketplace metrics from DB
async function getUserStats(userId) {
  const [[listingAgg]] = await pool.query(
    `SELECT COUNT(*) as totalListings,
            SUM(CASE WHEN status IN ('ACTIVE','PUBLISHED') THEN 1 ELSE 0 END) as activeListings
     FROM stu_listing_db.listings WHERE seller_id = ?`,
    [userId]
  );
  const [[txAgg]] = await pool.query(
    `SELECT COUNT(*) as completedTransactions,
            COALESCE(SUM(agreed_price), 0) as completedValue
     FROM stu_transaction_db.transactions
     WHERE (buyer_id = ? OR seller_id = ?) AND status = 'COMPLETED'`,
    [userId, userId]
  );
  const [[revAgg]] = await pool.query(
    `SELECT COUNT(*) as reviewCount, COALESCE(AVG(rating), 0) as avgRating
     FROM stu_interaction_db.reviews WHERE reviewee_id = ?`,
    [userId]
  );
  return {
    totalListings: Number(listingAgg?.totalListings || 0),
    activeListings: Number(listingAgg?.activeListings || 0),
    completedTransactions: Number(txAgg?.completedTransactions || 0),
    completedValue: Number(txAgg?.completedValue || 0),
    totalTransactionValue: Number(txAgg?.completedValue || 0),
    reviewCount: Number(revAgg?.reviewCount || 0),
    avgRating: Number(revAgg?.reviewCount || 0) > 0 ? Number(Number(revAgg.avgRating).toFixed(1)) : null,
  };
}

// Get Current User Profile
app.get('/api/v1/users/me', authenticateToken, async (req, res) => {
  try {
    const [users] = await pool.query(
      `SELECT u.id, u.student_id, u.email, u.full_name, u.phone_number, u.avatar_url,
              u.faculty, u.student_class, u.bio, u.role, u.status, u.created_at,
              v.status as verification_status
       FROM stu_identity_db.users u
       LEFT JOIN stu_identity_db.user_verifications v ON u.id = v.user_id
       WHERE u.id = ? ORDER BY v.id DESC LIMIT 1`,
      [req.user.id]
    );

    if (users.length === 0) {
      return failure(res, 'Người dùng không tồn tại', 404);
    }

    const user = users[0];
    const stats = await getUserStats(user.id);
    return success(res, {
      id: user.id,
      studentCode: user.student_id,
      email: user.email,
      fullName: user.full_name,
      phone: user.phone_number,
      avatarUrl: user.avatar_url,
      faculty: user.faculty || 'Công nghệ Thông tin',
      studentClass: user.student_class || 'D22_TH01',
      bio: user.bio || '',
      roles: [user.role],
      status: user.status,
      verificationStatus: user.verification_status || (user.role === 'STUDENT' ? 'UNVERIFIED' : 'VERIFIED'),
      createdAt: user.created_at,
      stats,
    });
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Get Public Seller Profile by ID (for ListingDetailPage -> Seller Profile)
app.get('/api/v1/users/:id/public', async (req, res) => {
  try {
    const targetId = Number(req.params.id);
    const [users] = await pool.query(
      `SELECT u.id, u.student_id, u.full_name, u.avatar_url, u.faculty, u.student_class, u.bio, u.role, u.status, u.created_at,
              v.status as verification_status
       FROM stu_identity_db.users u
       LEFT JOIN stu_identity_db.user_verifications v ON u.id = v.user_id
       WHERE u.id = ? ORDER BY v.id DESC LIMIT 1`,
      [targetId]
    );
    if (users.length === 0) {
      return failure(res, 'Không tìm thấy thông tin sinh viên STU', 404);
    }
    const u = users[0];
    const stats = await getUserStats(targetId);
    const [listings] = await pool.query(
      `SELECT l.*, c.name as categoryName,
              (SELECT image_url FROM stu_listing_db.listing_images WHERE listing_id = l.id ORDER BY display_order ASC LIMIT 1) as primaryImageUrl
       FROM stu_listing_db.listings l
       LEFT JOIN stu_listing_db.categories c ON l.category_id = c.id
       WHERE l.seller_id = ? AND l.status IN ('ACTIVE','PUBLISHED','TRADING','SOLD')
       ORDER BY l.id DESC`,
      [targetId]
    );
    const [reviews] = await pool.query(
      `SELECT r.id, r.reviewer_id as reviewerId, r.reviewee_id as revieweeId, r.transaction_id as transactionId,
              r.rating, r.comment, r.created_at as createdAt,
              rv.full_name as reviewerName, rv.student_id as reviewerStudentCode
       FROM stu_interaction_db.reviews r
       JOIN stu_identity_db.users rv ON rv.id = r.reviewer_id
       WHERE r.reviewee_id = ?
       ORDER BY r.id DESC`,
      [targetId]
    );

    const profile = {
      id: u.id,
      studentCode: u.student_id,
      fullName: u.full_name,
      avatarUrl: u.avatar_url,
      faculty: u.faculty || 'Công nghệ Thông tin',
      studentClass: u.student_class || '',
      bio: u.bio || 'Sinh viên Trường Đại học Công nghệ Sài Gòn (STU).',
      status: u.status,
      verificationStatus: u.verification_status || (u.role === 'STUDENT' ? 'UNVERIFIED' : 'VERIFIED'),
      createdAt: u.created_at,
    };

    return success(res, {
      ...profile,
      profile,
      stats,
      listings,
      reviews,
    });
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Forgot Password (Generate secure recovery code - 15m TTL)
app.post('/api/v1/auth/forgot-password', async (req, res) => {
  try {
    const email = (req.body.email || '').trim().toLowerCase();
    if (!email) {
      return failure(res, 'Vui lòng nhập email sinh viên STU', 400);
    }

    const [users] = await pool.query('SELECT id, email, full_name, status FROM stu_identity_db.users WHERE LOWER(email) = ?', [email]);
    let demoResetCode = null;

    if (users.length > 0 && users[0].status !== 'LOCKED') {
      const code = 'STU-' + crypto.randomBytes(3).toString('hex').toUpperCase();
      await pool.query('UPDATE stu_identity_db.password_reset_tokens SET used = 1 WHERE user_id = ? AND used = 0', [users[0].id]);
      await pool.query(
        'INSERT INTO stu_identity_db.password_reset_tokens (user_id, token, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 15 MINUTE))',
        [users[0].id, code]
      );
      demoResetCode = code;
    }

    // Anti-enumeration response while exposing demoResetCode for local defense verification
    return success(res, { demoResetCode }, 'Nếu email STU tồn tại trong hệ thống, mã xác nhận khôi phục mật khẩu đã được tạo.');
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Reset Password with verification code
app.post('/api/v1/auth/reset-password', async (req, res) => {
  try {
    const { email, token, newPassword } = req.body;
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanToken = (token || '').trim().toUpperCase();

    if (!cleanEmail || !cleanToken || !newPassword || newPassword.length < 6) {
      return failure(res, 'Vui lòng nhập đầy đủ email, mã khôi phục và mật khẩu mới (tối thiểu 6 ký tự)', 400);
    }

    const [rows] = await pool.query(
      `SELECT t.id as tokenId, u.id as userId
       FROM stu_identity_db.password_reset_tokens t
       JOIN stu_identity_db.users u ON u.id = t.user_id
       WHERE LOWER(u.email) = ? AND t.token = ? AND t.used = 0 AND t.expires_at > NOW()
       ORDER BY t.id DESC LIMIT 1`,
      [cleanEmail, cleanToken]
    );

    if (rows.length === 0) {
      return failure(res, 'Mã khôi phục không chính xác hoặc đã hết hạn', 400);
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    await pool.query('UPDATE stu_identity_db.users SET password_hash = ? WHERE id = ?', [newHash, rows[0].userId]);
    await pool.query('UPDATE stu_identity_db.password_reset_tokens SET used = 1 WHERE id = ?', [rows[0].tokenId]);

    return success(res, null, 'Đặt lại mật khẩu thành công! Bạn có thể đăng nhập bằng mật khẩu mới.');
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Logout
app.post('/api/v1/auth/logout', (req, res) => {
  return success(res, null, 'Đăng xuất thành công');
});

// ==========================================
// 2. STUDENT VERIFICATION API
// ==========================================

app.post('/api/v1/students/verify', authenticateToken, async (req, res) => {
  try {
    const { studentCode, evidenceReference, method = 'MANUAL_REVIEW' } = req.body;
    const cardImage = String(evidenceReference || '').trim();
    if (cardImage.length < 5) {
      return failure(res, 'Vui lòng tải lên ảnh thẻ sinh viên STU hoặc cung cấp đường dẫn minh chứng hợp lệ!', 400);
    }

    // Prevent duplicate pending or already-approved submissions
    const [existingVerifs] = await pool.query(
      `SELECT id, status, student_card_image_url
       FROM stu_identity_db.user_verifications
       WHERE user_id = ?
       ORDER BY id DESC LIMIT 1`,
      [req.user.id]
    );
    if (existingVerifs.length > 0) {
      const latest = existingVerifs[0];
      if (latest.status === 'APPROVED' || latest.status === 'VERIFIED') {
        return failure(res, 'Tài khoản của bạn đã được xác thực sinh viên STU trước đó!', 409);
      }
      if (latest.status === 'PENDING' && latest.student_card_image_url) {
        return failure(res, 'Bạn đã có hồ sơ xác minh thẻ sinh viên đang chờ Ban Kiểm Duyệt xét duyệt!', 409);
      }
    }

    if (studentCode) {
      const code = studentCode.trim().toUpperCase();
      if (!/^DH[0-9]{8}$/i.test(code) && !/^[A-Z0-9]{8,12}$/i.test(code)) {
        return failure(res, 'Mã số sinh viên không hợp lệ! MSSV trường STU gồm 10 ký tự (Ví dụ: DH52201642)', 400);
      }
      const [dupCode] = await pool.query(
        'SELECT id FROM stu_identity_db.users WHERE student_id = ? AND id <> ? LIMIT 1',
        [code, req.user.id]
      );
      if (dupCode.length > 0) {
        return failure(res, 'Mã số sinh viên này đã được liên kết với một tài khoản khác trên hệ thống STU!', 409);
      }
      await pool.query('UPDATE stu_identity_db.users SET student_id = ? WHERE id = ?', [code, req.user.id]);
    }

    // MANUAL_REVIEW waits for Moderator approval; INSTITUTION_API checks STU domain and auto-approves
    const isInstitutionalSso = method === 'INSTITUTION_API' && /@(student\.)?stu\.edu\.vn$/i.test(req.user.email || '');
    const initialStatus = isInstitutionalSso ? 'APPROVED' : 'PENDING';

    let verifId;
    if (existingVerifs.length > 0 && existingVerifs[0].status === 'PENDING' && !existingVerifs[0].student_card_image_url) {
      verifId = existingVerifs[0].id;
      await pool.query(
        `UPDATE stu_identity_db.user_verifications
         SET student_card_image_url = ?, status = ?, rejection_reason = NULL
         WHERE id = ?`,
        [cardImage, initialStatus, verifId]
      );
    } else {
      const [result] = await pool.query(
        `INSERT INTO stu_identity_db.user_verifications (user_id, student_card_image_url, status)
         VALUES (?, ?, ?)`,
        [req.user.id, cardImage, initialStatus]
      );
      verifId = result.insertId;
    }

    if (initialStatus === 'PENDING') {
      try {
        const [mods] = await pool.query(
          "SELECT id FROM stu_identity_db.users WHERE role IN ('MODERATOR', 'ADMIN') AND status = 'ACTIVE'"
        );
        for (const m of mods) {
          await pool.query(
            `INSERT INTO stu_interaction_db.notifications (user_id, title, content, type, link_url)
             VALUES (?, 'Hồ sơ xác minh thẻ SV mới cần duyệt', ?, 'VERIFICATION', '/moderator/verifications')`,
            [m.id, `Sinh viên ${req.user.fullName} (${studentCode || req.user.studentCode || 'STU'}) vừa nộp ảnh thẻ SV chờ Kiểm duyệt viên đối chiếu.`]
          );
        }
      } catch (e) {}
    }

    return success(
      res,
      { id: verifId, status: initialStatus },
      initialStatus === 'APPROVED'
        ? 'Xác minh thẻ sinh viên STU qua SSO thành công!'
        : 'Đã gửi hồ sơ xác minh thẻ sinh viên! Kiểm duyệt viên STU sẽ xét duyệt sớm.',
      201
    );
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

app.get('/api/v1/students/my-verifications', authenticateToken, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT v.id, v.user_id as userId, u.student_id as studentCode,
              v.student_card_image_url as evidenceReference,
              v.status, v.rejection_reason as rejectionReason,
              v.verified_at as verifiedAt, v.created_at as createdAt,
              'MANUAL_REVIEW' as method
       FROM stu_identity_db.user_verifications v
       JOIN stu_identity_db.users u ON u.id = v.user_id
       WHERE v.user_id = ?
       ORDER BY v.id DESC`,
      [req.user.id]
    );
    return success(res, rows);
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// ==========================================
// 3. CATEGORIES & LISTINGS API
// ==========================================

// Get Categories
app.get('/api/v1/categories', async (req, res) => {
  try {
    const [categories] = await pool.query(
      'SELECT id, name, slug, icon_url, sort_order, is_active FROM stu_listing_db.categories WHERE is_active = 1 ORDER BY sort_order ASC'
    );
    return success(res, categories);
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Get Public Listings (Search, category, price range, condition, sort, paging)
app.get('/api/v1/listings', async (req, res) => {
  try {
    const {
      keyword,
      search,
      q,
      categoryId,
      minPrice,
      maxPrice,
      condition,
      itemCondition,
      todayOnly,
      dateFilter,
      sortBy = 'newest',
      page = 0,
      size = 50,
    } = req.query;
    const searchTerm = (keyword || search || q || '').trim();
    const condFilter = (condition || itemCondition || '').trim().toUpperCase();
    const isTodayFilter =
      todayOnly === 'true' ||
      todayOnly === '1' ||
      String(dateFilter || '').trim().toUpperCase() === 'TODAY';

    let whereClause = `
      WHERE l.status IN ('ACTIVE', 'PUBLISHED')
        AND l.status NOT IN ('TRADING', 'IN_TRANSACTION', 'RESERVED', 'PENDING_MEETUP', 'SOLD', 'HIDDEN', 'BANNED')
        AND l.id NOT IN (
          SELECT DISTINCT listing_id FROM stu_transaction_db.transactions 
          WHERE status IN ('ACCEPTED', 'IN_PROGRESS', 'CONFIRMED')
        )
    `;
    const filterParams = [];

    if (searchTerm) {
      whereClause += ' AND (l.title LIKE ? OR l.description LIKE ? OR c.name LIKE ? OR l.location_notes LIKE ? OR u.full_name LIKE ?)';
      filterParams.push(`%${searchTerm}%`, `%${searchTerm}%`, `%${searchTerm}%`, `%${searchTerm}%`, `%${searchTerm}%`);
    }

    if (categoryId) {
      whereClause += ' AND l.category_id = ?';
      filterParams.push(Number(categoryId));
    }

    if (minPrice !== undefined && minPrice !== '' && !isNaN(Number(minPrice))) {
      whereClause += ' AND l.price >= ?';
      filterParams.push(Number(minPrice));
    }

    if (maxPrice !== undefined && maxPrice !== '' && !isNaN(Number(maxPrice))) {
      whereClause += ' AND l.price <= ?';
      filterParams.push(Number(maxPrice));
    }

    if (condFilter && condFilter !== 'ALL') {
      if (condFilter === 'NEW' || condFilter === 'BRAND_NEW') {
        whereClause += " AND l.item_condition = 'BRAND_NEW'";
      } else if (condFilter === 'LIKE_NEW') {
        whereClause += " AND l.item_condition = 'LIKE_NEW'";
      } else if (condFilter === 'USED' || condFilter === 'USED_GOOD') {
        whereClause += " AND l.item_condition IN ('USED_GOOD', 'USED_FAIR')";
      } else {
        whereClause += ' AND l.item_condition = ?';
        filterParams.push(condFilter);
      }
    }

    if (isTodayFilter) {
      whereClause += ' AND DATE(l.created_at) = CURDATE()';
    }

    let orderClause = ' ORDER BY l.is_boosted DESC, l.id DESC';
    if (sortBy === 'price_asc') orderClause = ' ORDER BY l.price ASC, l.id DESC';
    else if (sortBy === 'price_desc') orderClause = ' ORDER BY l.price DESC, l.id DESC';

    const query = `
      SELECT l.id, l.seller_id as sellerId, l.category_id as categoryId, l.title, l.description,
             l.price, l.item_condition as itemCondition, l.status, l.is_boosted as isBoosted,
             l.location_notes as locationNotes, l.created_at as createdAt,
             c.name as categoryName, u.full_name as sellerName, u.student_id as sellerStudentCode,
             (SELECT image_url FROM stu_listing_db.listing_images WHERE listing_id = l.id ORDER BY display_order ASC LIMIT 1) as primaryImageUrl
      FROM stu_listing_db.listings l
      LEFT JOIN stu_listing_db.categories c ON l.category_id = c.id
      LEFT JOIN stu_identity_db.users u ON l.seller_id = u.id
      ${whereClause}
      ${orderClause}
      LIMIT ? OFFSET ?
    `;

    const [listings] = await pool.query(query, [...filterParams, Number(size), Number(page) * Number(size)]);
    const [countResult] = await pool.query(
      `SELECT count(*) as total
       FROM stu_listing_db.listings l
       LEFT JOIN stu_listing_db.categories c ON l.category_id = c.id
       LEFT JOIN stu_identity_db.users u ON l.seller_id = u.id
       ${whereClause}`,
      filterParams
    );

    const total = Number(countResult[0]?.total || 0);
    return success(res, {
      content: listings,
      totalElements: total,
      totalPages: Math.ceil(total / Number(size)),
      page: Number(page),
      size: Number(size),
    });
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// My Listings (MUST be defined before /api/v1/listings/:id so Express does not match :id='my-listings')
app.get('/api/v1/listings/my-listings', authenticateToken, async (req, res) => {
  try {
    const [listings] = await pool.query(
      `SELECT l.*, c.name as categoryName,
              (SELECT image_url FROM stu_listing_db.listing_images WHERE listing_id = l.id ORDER BY display_order ASC LIMIT 1) as primaryImageUrl
       FROM stu_listing_db.listings l
       LEFT JOIN stu_listing_db.categories c ON l.category_id = c.id
       WHERE l.seller_id = ? ORDER BY l.id DESC`,
      [req.user.id]
    );
    return success(res, { content: listings, totalElements: listings.length });
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Get Single Listing Detail
app.get('/api/v1/listings/:id', async (req, res) => {
  try {
    const listingId = Number(req.params.id);
    if (!Number.isInteger(listingId) || listingId <= 0) {
      return failure(res, 'Mã bài đăng không hợp lệ', 400);
    }

    const [listings] = await pool.query(
      `SELECT l.*, c.name as categoryName,
              u.full_name as sellerName, u.student_id as sellerStudentCode,
              u.faculty as sellerFaculty, u.avatar_url as sellerAvatarUrl,
              u.email as sellerEmail, u.phone_number as sellerPhone
       FROM stu_listing_db.listings l
       LEFT JOIN stu_listing_db.categories c ON l.category_id = c.id
       LEFT JOIN stu_identity_db.users u ON l.seller_id = u.id
       WHERE l.id = ?`,
      [listingId]
    );

    if (listings.length === 0) {
      return failure(res, 'Không tìm thấy tin đăng', 404);
    }

    const listing = listings[0];
    const [images] = await pool.query(
      'SELECT id, image_url as imageUrl, display_order as displayOrder, is_primary as isPrimary FROM stu_listing_db.listing_images WHERE listing_id = ? ORDER BY display_order ASC',
      [listing.id]
    );
    const sellerStats = listing.seller_id ? await getUserStats(listing.seller_id) : null;

    // Increment view_count safely
    pool.query('UPDATE stu_listing_db.listings SET view_count = view_count + 1 WHERE id = ?', [listing.id]).catch(() => {});

    return success(res, {
      ...listing,
      images,
      sellerStats,
    });
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Helper: Smart Vietnamese keyword matcher (blocks accented AND unaccented bypasses without false positives like "bảng giá" vs "bằng giả")
function normalizeVietnamese(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

function matchesForbiddenKeyword(text, keyword) {
  const rawLower = String(text || '').toLowerCase().replace(/\s+/g, ' ');
  const kwLower = String(keyword || '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (!kwLower) return false;
  if (rawLower.includes(kwLower)) return true;

  // Check unaccented bypass: split into words and compare normalized sequences where raw slice has no contradicting accents
  const normKw = normalizeVietnamese(kwLower);
  const rawWords = rawLower.split(/[^a-z0-9àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ_]+/i).filter(Boolean);
  const kwWords = normKw.split(/\s+/).filter(Boolean);
  if (kwWords.length === 0) return false;

  const vnDiacriticRegex = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;
  for (let i = 0; i <= rawWords.length - kwWords.length; i++) {
    const slice = rawWords.slice(i, i + kwWords.length);
    const normSlice = slice.map(normalizeVietnamese).join(' ');
    if (normSlice === normKw && !vnDiacriticRegex.test(slice.join(' '))) {
      return true;
    }
  }
  return false;
}

// Helper: Screen text against active forbidden_keywords in stu_moderation_db
async function screenForbiddenKeywords(text) {
  const [keywords] = await pool.query(
    'SELECT keyword, severity, category FROM stu_moderation_db.forbidden_keywords WHERE is_active = 1'
  );
  const matchedAutoReject = keywords.find((k) => k.severity === 'AUTO_REJECT' && matchesForbiddenKeyword(text, k.keyword));
  const matchedFlag = keywords.find((k) => k.severity === 'FLAG_FOR_REVIEW' && matchesForbiddenKeyword(text, k.keyword));
  return { matchedAutoReject, matchedFlag };
}

// Create New Listing (with strict validation & forbidden_keywords auto-screening)
app.post('/api/v1/listings', authenticateToken, requireVerifiedStudent, async (req, res) => {
  try {
    const {
      categoryId,
      title,
      description,
      price,
      postType = 'SELL',
      itemCondition,
      submitForReview = true,
      images,
      locationNotes,
      campusLocation,
      meetupTime,
    } = req.body;

    const cleanTitle = String(title || '').trim();
    const cleanDesc = String(description || '').trim();
    const cleanPostType = String(postType || 'SELL').toUpperCase();
    const catId = Number(categoryId);

    if (!['SELL', 'EXCHANGE', 'GIVEAWAY'].includes(cleanPostType)) {
      return failure(res, 'Hình thức đăng tin không hợp lệ (chỉ chấp nhận SELL, EXCHANGE hoặc GIVEAWAY)', 400);
    }
    if (!cleanTitle || cleanTitle.length < 5 || cleanTitle.length > 200) {
      return failure(res, 'Tiêu đề tin đăng phải dài từ 5 đến 200 ký tự', 400);
    }
    if (!cleanDesc || cleanDesc.length < 10 || cleanDesc.length > 5000) {
      return failure(res, 'Mô tả sản phẩm phải dài từ 10 đến 5000 ký tự', 400);
    }
    if (!Number.isInteger(catId) || catId <= 0) {
      return failure(res, 'Vui lòng chọn danh mục sản phẩm hợp lệ', 400);
    }

    const [catRows] = await pool.query(
      'SELECT id, is_active FROM stu_listing_db.categories WHERE id = ?',
      [catId]
    );
    if (catRows.length === 0 || !catRows[0].is_active) {
      return failure(res, 'Danh mục sản phẩm không tồn tại hoặc đang bị tạm ẩn', 400);
    }

    const rawPrice = cleanPostType === 'GIVEAWAY' || cleanPostType === 'EXCHANGE' ? 0 : Number(price);
    if (!Number.isFinite(rawPrice) || rawPrice < 0) {
      return failure(res, 'Giá bán không được âm và phải là số hợp lệ', 400);
    }
    if (rawPrice > 500000000) {
      return failure(res, 'Mức giá vượt quá giới hạn cho phép trên sàn sinh viên STU (tối đa 500.000.000 VNĐ)', 400);
    }
    if (cleanPostType === 'SELL' && rawPrice <= 0) {
      return failure(res, 'Tin đăng bán cần nhập mức giá lớn hơn 0 VNĐ (hoặc chọn hình thức Trao đổi / Tặng bạn STU)', 400);
    }
    const numPrice = rawPrice;

    if (Array.isArray(images) && images.length > 5) {
      return failure(res, 'Mỗi tin đăng chỉ được phép tải lên tối đa 5 hình ảnh', 400);
    }

    // Automatic forbidden keywords check from stu_moderation_db
    const { matchedAutoReject, matchedFlag } = await screenForbiddenKeywords(`${cleanTitle} ${cleanDesc}`);
    if (matchedAutoReject) {
      await recordModerationLog({
        moderatorId: req.user.id,
        actionType: 'AUTO_REJECT_KEYWORD',
        targetType: 'LISTING',
        targetId: 0,
        reason: `Chặn tự động tin đăng chứa từ khóa cấm "${matchedAutoReject.keyword}" (${matchedAutoReject.category})`,
      });
      return failure(
        res,
        `Nội dung tin đăng vi phạm quy chế STU: chứa từ khóa bị cấm "${matchedAutoReject.keyword}". Vui lòng chỉnh sửa trước khi đăng.`,
        400
      );
    }

    // Map itemCondition to DB Enum
    let dbCondition = 'USED_GOOD';
    if (itemCondition === 'NEW' || itemCondition === 'BRAND_NEW') dbCondition = 'BRAND_NEW';
    else if (itemCondition === 'LIKE_NEW') dbCondition = 'LIKE_NEW';
    else if (itemCondition === 'USED_FAIR') dbCondition = 'USED_FAIR';
    else if (itemCondition === 'USED' || itemCondition === 'USED_GOOD') dbCondition = 'USED_GOOD';

    // Mọi tin gửi duyệt sẽ chuyển sang PENDING_APPROVAL để Ban Kiểm Duyệt / Admin phê duyệt
    const status = submitForReview ? 'PENDING_APPROVAL' : 'DRAFT';

    let finalLocationNotes = 'Khuôn viên trường Đại học Công Nghệ Sài Gòn (STU)';
    if (locationNotes) {
      finalLocationNotes = String(locationNotes).slice(0, 255);
    } else if (campusLocation) {
      finalLocationNotes = (meetupTime ? `${campusLocation} • ${meetupTime}` : campusLocation).slice(0, 255);
    }

    const [result] = await pool.query(
      `INSERT INTO stu_listing_db.listings 
       (seller_id, category_id, title, description, price, item_condition, status, location_notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, catId, cleanTitle, cleanDesc, numPrice, dbCondition, status, finalLocationNotes]
    );

    const listingId = result.insertId;

    // Cảnh báo kiểm toán nếu giá cao bất thường (>= 10.000.000 đ) hoặc có từ khóa cần kiểm tra
    if (numPrice >= 10000000) {
      await recordAuditLog({
        actorId: req.user.id,
        actorName: req.user.fullName,
        actorRole: req.user.role,
        action: 'ABNORMAL_PRICE_ALERT',
        targetType: 'LISTING',
        targetId: listingId,
        details: `Cảnh báo tin đăng có mức giá bất thường (${numPrice.toLocaleString('vi-VN')} đ): "${cleanTitle}" - cần Admin kiểm duyệt kỹ.`
      });
    }
    if (matchedFlag) {
      await recordModerationLog({
        moderatorId: req.user.id,
        actionType: 'FLAG_KEYWORD',
        targetType: 'LISTING',
        targetId: listingId,
        reason: `Tin đăng #${listingId} chứa từ khóa nhạy cảm "${matchedFlag.keyword}" cần kiểm duyệt viên chú ý.`,
      });
    }

    // Thông báo cho Ban Quản trị (Admin & Moderator) về tin đăng mới
    for (const staffId of [1, 2]) {
      try {
        await pool.query(
          `INSERT INTO stu_interaction_db.notifications (user_id, title, content, type, link_url)
           VALUES (?, ?, ?, 'SYSTEM', ?)`,
          [
            staffId,
            numPrice >= 10000000
              ? '⚠️ Cảnh báo tin giá cao bất thường cần duyệt'
              : matchedFlag
              ? `⚠️ Tin mới có từ khóa nhạy cảm ("${matchedFlag.keyword}")`
              : 'Tin đăng mới cần kiểm duyệt',
            `Sinh viên ${req.user.fullName} vừa đăng tin #${listingId} "${cleanTitle}" (${numPrice.toLocaleString('vi-VN')} đ) đang chờ kiểm duyệt.`,
            staffId === 1 ? '/admin/listings' : '/moderator/listings',
          ]
        );
      } catch (notifErr) {}
    }

    // Insert Images (never persist ephemeral blob: URLs)
    const fallbackImg = 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600&auto=format&fit=crop&q=80';
    const validImages = Array.isArray(images)
      ? images
          .map((img) => img.url || img.previewUrl || img.storageKey || '')
          .filter((u) => u && !u.startsWith('blob:') && !u.startsWith('uploads/listings/'))
      : [];

    if (validImages.length > 0) {
      for (let i = 0; i < validImages.length; i++) {
        await pool.query(
          `INSERT INTO stu_listing_db.listing_images (listing_id, image_url, display_order, is_primary)
           VALUES (?, ?, ?, ?)`,
          [listingId, validImages[i], i, i === 0 ? 1 : 0]
        );
      }
    } else {
      await pool.query(
        `INSERT INTO stu_listing_db.listing_images (listing_id, image_url, display_order, is_primary)
         VALUES (?, ?, 0, 1)`,
        [listingId, fallbackImg]
      );
    }

    return success(res, { id: listingId, title: cleanTitle, status }, 'Đăng tin sản phẩm lên sàn STU thành công!', 201);
  } catch (err) {
    console.error(err);
    return failure(res, 'Lỗi khi tạo tin: ' + err.message, 500);
  }
});

// Update Status (SOLD, HIDDEN, ACTIVE, DRAFT, PENDING_APPROVAL) with strict ownership, enum & moderation guard
app.patch('/api/v1/listings/:id/status', authenticateToken, requireVerifiedStudent, async (req, res) => {
  try {
    const { status } = req.body;
    const listingId = Number(req.params.id);
    if (!Number.isInteger(listingId) || listingId <= 0) {
      return failure(res, 'Mã tin đăng không hợp lệ', 400);
    }

    const allowedSellerStatuses = ['DRAFT', 'PENDING_APPROVAL', 'ACTIVE', 'SOLD', 'HIDDEN'];
    const allowedStaffStatuses = [...allowedSellerStatuses, 'REJECTED', 'TRADING', 'RESERVED', 'EXCHANGED'];
    const isAdmin = req.user.role === 'ADMIN' || req.user.role === 'MODERATOR';

    if (!status || !(isAdmin ? allowedStaffStatuses : allowedSellerStatuses).includes(status)) {
      return failure(res, 'Trạng thái tin đăng không hợp lệ', 400);
    }

    const [existing] = await pool.query(
      'SELECT id, seller_id, title, description, status FROM stu_listing_db.listings WHERE id = ?',
      [listingId]
    );
    if (existing.length === 0) return failure(res, 'Không tìm thấy tin đăng', 404);
    const cur = existing[0];

    if (cur.seller_id !== req.user.id && !isAdmin) {
      return failure(res, 'Bạn không có quyền thay đổi trạng thái bài đăng của người khác', 403);
    }

    if (!isAdmin && cur.status === 'SOLD') {
      return failure(
        res,
        'Tin đăng đã hoàn tất giao dịch (SOLD) không thể thay đổi trạng thái để bảo toàn lịch sử giao dịch.',
        400
      );
    }

    // Prevent seller from bypassing moderation directly from DRAFT/PENDING_APPROVAL/REJECTED to ACTIVE
    if (!isAdmin && status === 'ACTIVE' && ['DRAFT', 'PENDING_APPROVAL', 'REJECTED'].includes(cur.status)) {
      return failure(
        res,
        'Tin nháp, chờ duyệt hoặc bị từ chối cần gửi Ban Kiểm Duyệt STU phê duyệt trước khi hiển thị công khai.',
        403
      );
    }

    // Prevent seller from self-unhiding a listing forcibly removed by Moderation or hidden before approval
    if (!isAdmin && status === 'ACTIVE' && cur.status === 'HIDDEN') {
      const [removedRows] = await pool.query(
        `SELECT id FROM stu_moderation_db.reports
         WHERE target_type = 'LISTING' AND target_id = ? AND status = 'RESOLVED' AND resolution_action = 'CONTENT_REMOVED'
         LIMIT 1`,
        [listingId]
      );
      if (removedRows.length > 0) {
        return failure(
          res,
          'Tin đăng này đã bị Ban Kiểm Duyệt STU gỡ do vi phạm quy chế nên không thể tự hiển thị lại.',
          403
        );
      }

      const [lastModLog] = await pool.query(
        `SELECT action_type FROM stu_moderation_db.moderation_audit_logs
         WHERE target_type = 'LISTING' AND target_id = ? AND action_type IN ('HIDE_UNAPPROVED', 'APPROVE_LISTING')
         ORDER BY id DESC LIMIT 1`,
        [listingId]
      );
      if (lastModLog.length > 0 && lastModLog[0].action_type === 'HIDE_UNAPPROVED') {
        return failure(
          res,
          'Tin đăng này được ẩn khi chưa qua kiểm duyệt. Vui lòng bấm Chỉnh sửa và gửi Ban Kiểm Duyệt STU phê duyệt trước khi hiển thị công khai.',
          403
        );
      }
    }

    // Prevent seller from reopening/hiding a listing currently in an accepted/confirmed transaction
    if (!isAdmin && ['DRAFT', 'HIDDEN'].includes(status)) {
      const [activeTx] = await pool.query(
        "SELECT COUNT(*) as cnt FROM stu_transaction_db.transactions WHERE listing_id = ? AND status IN ('ACCEPTED', 'CONFIRMED', 'DISPUTED')",
        [listingId]
      );
      if (Number(activeTx[0]?.cnt || 0) > 0) {
        return failure(res, 'Tin đăng đang có giao dịch hẹn gặp tại STU nên không thể ẩn hoặc chuyển về nháp.', 409);
      }
    }

    // Record a moderation marker when an unapproved listing is hidden so it cannot bypass moderation later
    if (!isAdmin && status === 'HIDDEN' && ['DRAFT', 'PENDING_APPROVAL', 'REJECTED'].includes(cur.status)) {
      await recordModerationLog({
        moderatorId: req.user.id,
        actionType: 'HIDE_UNAPPROVED',
        targetType: 'LISTING',
        targetId: listingId,
        reason: `Người bán tạm ẩn tin #${listingId} khi tin ở trạng thái ${cur.status} (chưa được duyệt công khai).`,
      });
    }

    // Re-screen keywords if submitting for review
    if (status === 'PENDING_APPROVAL') {
      const { matchedAutoReject } = await screenForbiddenKeywords(`${cur.title} ${cur.description}`);
      if (matchedAutoReject) {
        return failure(
          res,
          `Nội dung tin đăng chứa từ khóa bị cấm "${matchedAutoReject.keyword}". Vui lòng chỉnh sửa trước khi gửi duyệt.`,
          400
        );
      }
    }

    await pool.query('UPDATE stu_listing_db.listings SET status = ?, updated_at = NOW() WHERE id = ?', [status, listingId]);
    return success(res, { id: listingId, status }, 'Cập nhật trạng thái tin thành công');
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Update Listing Details (Title, Description, Price, Status) with full validation & keyword re-screening
app.put('/api/v1/listings/:id', authenticateToken, requireVerifiedStudent, async (req, res) => {
  try {
    const listingId = Number(req.params.id);
    if (!Number.isInteger(listingId) || listingId <= 0) {
      return failure(res, 'Mã tin đăng không hợp lệ', 400);
    }

    const { title, description, price, status, locationNotes, categoryId } = req.body;

    const [existing] = await pool.query(
      'SELECT id, seller_id, title, description, price, status, category_id FROM stu_listing_db.listings WHERE id = ?',
      [listingId]
    );
    if (existing.length === 0) return failure(res, 'Không tìm thấy tin đăng', 404);
    const cur = existing[0];

    const isAdmin = req.user.role === 'ADMIN';
    if (cur.seller_id !== req.user.id && !isAdmin) {
      return failure(res, 'Bạn không có quyền chỉnh sửa bài đăng của người khác', 403);
    }

    if (!isAdmin && cur.status === 'SOLD') {
      return failure(res, 'Tin đăng đã hoàn tất giao dịch (SOLD) không thể chỉnh sửa nội dung.', 400);
    }

    if (!isAdmin) {
      const [activeTx] = await pool.query(
        "SELECT COUNT(*) as cnt FROM stu_transaction_db.transactions WHERE listing_id = ? AND status IN ('ACCEPTED', 'CONFIRMED', 'DISPUTED')",
        [listingId]
      );
      if (Number(activeTx[0]?.cnt || 0) > 0) {
        return failure(res, 'Tin đăng đang có giao dịch hẹn gặp tại STU nên không thể chỉnh sửa lúc này.', 409);
      }
    }

    const nextTitle = title !== undefined ? String(title).trim() : cur.title;
    const nextDesc = description !== undefined ? String(description).trim() : cur.description;
    if (!nextTitle || nextTitle.length < 5 || nextTitle.length > 200) {
      return failure(res, 'Tiêu đề tin đăng phải dài từ 5 đến 200 ký tự', 400);
    }
    if (!nextDesc || nextDesc.length < 10 || nextDesc.length > 5000) {
      return failure(res, 'Mô tả chi tiết đồ dùng phải dài từ 10 đến 5000 ký tự', 400);
    }

    let nextPrice = Number(cur.price);
    if (price !== undefined && price !== '') {
      const parsedPrice = Number(price);
      if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
        return failure(res, 'Giá bán không được âm và phải là số hợp lệ', 400);
      }
      if (parsedPrice > 500000000) {
        return failure(res, 'Mức giá vượt quá giới hạn cho phép (tối đa 500.000.000 VNĐ)', 400);
      }
      nextPrice = parsedPrice;
    }

    let nextCategoryId = cur.category_id;
    if (categoryId !== undefined && categoryId !== null && categoryId !== '') {
      const parsedCat = Number(categoryId);
      if (!Number.isInteger(parsedCat) || parsedCat <= 0) {
        return failure(res, 'Danh mục sản phẩm không hợp lệ', 400);
      }
      const [catRows] = await pool.query('SELECT id, is_active FROM stu_listing_db.categories WHERE id = ?', [parsedCat]);
      if (catRows.length === 0 || !catRows[0].is_active) {
        return failure(res, 'Danh mục sản phẩm không tồn tại hoặc đang bị tạm ẩn', 400);
      }
      nextCategoryId = parsedCat;
    }

    // Validate status transition strictly
    const allowedUpdateStatuses = ['DRAFT', 'PENDING_APPROVAL', 'ACTIVE', 'SOLD', 'HIDDEN'];
    let nextStatus = cur.status;
    if (status !== undefined && status !== null && status !== '') {
      if (!allowedUpdateStatuses.includes(status)) {
        return failure(res, 'Trạng thái cập nhật không hợp lệ', 400);
      }
      if (!isAdmin && status === 'ACTIVE' && ['DRAFT', 'PENDING_APPROVAL', 'REJECTED'].includes(cur.status)) {
        return failure(
          res,
          'Tin nháp, chờ duyệt hoặc bị từ chối không thể tự chuyển sang Đang hiển thị. Hãy gửi lại Ban Kiểm Duyệt STU.',
          403
        );
      }
      if (!isAdmin && status === 'ACTIVE' && cur.status === 'HIDDEN') {
        const [removedRows] = await pool.query(
          `SELECT id FROM stu_moderation_db.reports
           WHERE target_type = 'LISTING' AND target_id = ? AND status = 'RESOLVED' AND resolution_action = 'CONTENT_REMOVED'
           LIMIT 1`,
          [listingId]
        );
        if (removedRows.length > 0) {
          return failure(
            res,
            'Tin đăng này đã bị Ban Kiểm Duyệt STU gỡ do vi phạm quy chế nên không thể tự hiển thị lại.',
            403
          );
        }
        const [lastModLog] = await pool.query(
          `SELECT action_type FROM stu_moderation_db.moderation_audit_logs
           WHERE target_type = 'LISTING' AND target_id = ? AND action_type IN ('HIDE_UNAPPROVED', 'APPROVE_LISTING')
           ORDER BY id DESC LIMIT 1`,
          [listingId]
        );
        if (lastModLog.length > 0 && lastModLog[0].action_type === 'HIDE_UNAPPROVED') {
          return failure(
            res,
            'Tin đăng này được ẩn khi chưa qua kiểm duyệt. Vui lòng chọn "Gửi Ban Kiểm Duyệt STU phê duyệt" trước khi hiển thị công khai.',
            403
          );
        }
      }
      if (!isAdmin && status === 'HIDDEN' && ['DRAFT', 'PENDING_APPROVAL', 'REJECTED'].includes(cur.status)) {
        await recordModerationLog({
          moderatorId: req.user.id,
          actionType: 'HIDE_UNAPPROVED',
          targetType: 'LISTING',
          targetId: listingId,
          reason: `Người bán tạm ẩn tin #${listingId} khi tin ở trạng thái ${cur.status} (chưa được duyệt công khai).`,
        });
      }
      nextStatus = status;
    }

    // Re-screen forbidden keywords on updated title & description to prevent bypass after approval
    const { matchedAutoReject, matchedFlag } = await screenForbiddenKeywords(`${nextTitle} ${nextDesc}`);
    if (matchedAutoReject) {
      await recordModerationLog({
        moderatorId: req.user.id,
        actionType: 'AUTO_REJECT_KEYWORD',
        targetType: 'LISTING',
        targetId: listingId,
        reason: `Chặn cập nhật tin #${listingId} chứa từ khóa cấm "${matchedAutoReject.keyword}" (${matchedAutoReject.category})`,
      });
      return failure(
        res,
        `Nội dung chỉnh sửa vi phạm quy chế STU: chứa từ khóa bị cấm "${matchedAutoReject.keyword}".`,
        400
      );
    }
    if (matchedFlag) {
      await recordModerationLog({
        moderatorId: req.user.id,
        actionType: 'FLAG_KEYWORD',
        targetType: 'LISTING',
        targetId: listingId,
        reason: `Tin đăng #${listingId} sau khi chỉnh sửa chứa từ khóa nhạy cảm "${matchedFlag.keyword}".`,
      });
    }

    if (nextPrice >= 10000000 && nextPrice !== Number(cur.price)) {
      await recordAuditLog({
        actorId: req.user.id,
        actorName: req.user.fullName,
        actorRole: req.user.role,
        action: 'ABNORMAL_PRICE_ALERT',
        targetType: 'LISTING',
        targetId: listingId,
        details: `Cảnh báo chỉnh sửa tin #${listingId} lên mức giá cao bất thường (${nextPrice.toLocaleString('vi-VN')} đ): "${nextTitle}".`,
      });
    }

    await pool.query(
      `UPDATE stu_listing_db.listings 
       SET title = ?,
           description = ?,
           price = ?,
           category_id = ?,
           status = ?,
           location_notes = COALESCE(?, location_notes),
           updated_at = NOW()
       WHERE id = ?`,
      [
        nextTitle,
        nextDesc,
        nextPrice,
        nextCategoryId,
        nextStatus,
        locationNotes ? String(locationNotes).slice(0, 255) : null,
        listingId,
      ]
    );
    return success(res, { id: listingId, title: nextTitle, price: nextPrice, status: nextStatus }, 'Cập nhật tin đăng thành công!');
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Update Profile (persist fullName, phone, faculty, studentClass, bio, avatarUrl)
app.put('/api/v1/users/me', authenticateToken, async (req, res) => {
  try {
    const { fullName, phone, faculty, studentClass, bio, avatarUrl } = req.body;
    await pool.query(
      `UPDATE stu_identity_db.users
       SET full_name = COALESCE(?, full_name),
           phone_number = COALESCE(?, phone_number),
           faculty = COALESCE(?, faculty),
           student_class = COALESCE(?, student_class),
           bio = COALESCE(?, bio),
           avatar_url = COALESCE(?, avatar_url)
       WHERE id = ?`,
      [
        fullName || null,
        phone !== undefined ? phone : null,
        faculty || null,
        studentClass || null,
        bio !== undefined ? bio : null,
        avatarUrl || null,
        req.user.id,
      ]
    );
    return success(
      res,
      { fullName, phone, faculty, studentClass, bio, avatarUrl },
      'Cập nhật hồ sơ sinh viên thành công!'
    );
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Soft-hide Listing ONLY (never hard-delete rows from stu_listing_db.listings or listing_images)
app.delete('/api/v1/listings/:id', authenticateToken, requireVerifiedStudent, async (req, res) => {
  try {
    const listingId = Number(req.params.id);
    if (!Number.isInteger(listingId) || listingId <= 0) {
      return failure(res, 'Mã tin đăng không hợp lệ', 400);
    }
    const [existing] = await pool.query(
      'SELECT id, seller_id, title, status FROM stu_listing_db.listings WHERE id = ?',
      [listingId]
    );
    if (existing.length === 0) return failure(res, 'Không tìm thấy tin đăng', 404);
    const cur = existing[0];
    const isAdmin = req.user.role === 'ADMIN';
    if (cur.seller_id !== req.user.id && !isAdmin) {
      return failure(res, 'Bạn không có quyền ẩn bài đăng của người khác', 403);
    }

    if (!isAdmin && cur.status === 'SOLD') {
      return failure(
        res,
        'Tin đăng đã hoàn tất giao dịch (SOLD) không thể ẩn để bảo toàn lịch sử giao dịch.',
        400
      );
    }

    const [openTx] = await pool.query(
      "SELECT COUNT(*) as cnt FROM stu_transaction_db.transactions WHERE listing_id = ? AND status IN ('REQUESTED', 'ACCEPTED', 'CONFIRMED', 'DISPUTED')",
      [listingId]
    );
    if (Number(openTx[0]?.cnt || 0) > 0) {
      return failure(
        res,
        'Không thể ẩn tin đăng vì đang có giao dịch chờ xác nhận hoặc đang diễn ra tại STU. Vui lòng hoàn tất hoặc hủy giao dịch trước.',
        409
      );
    }

    if (!isAdmin && ['DRAFT', 'PENDING_APPROVAL', 'REJECTED'].includes(cur.status)) {
      await recordModerationLog({
        moderatorId: req.user.id,
        actionType: 'HIDE_UNAPPROVED',
        targetType: 'LISTING',
        targetId: listingId,
        reason: `Người bán tạm ẩn tin #${listingId} khi tin ở trạng thái ${cur.status} (chưa được duyệt công khai).`,
      });
    }

    await pool.query(
      "UPDATE stu_listing_db.listings SET status = 'HIDDEN', updated_at = NOW() WHERE id = ?",
      [listingId]
    );
    return success(
      res,
      { id: listingId, status: 'HIDDEN', softHidden: true },
      'Đã ẩn tin đăng khỏi sàn STU (hệ thống chỉ ẩn tin, không xóa vĩnh viễn dữ liệu)'
    );
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// ==========================================
// 4. FAVORITES & INTERACTIONS
// ==========================================

app.get('/api/v1/favorites', authenticateToken, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT f.id as favoriteId, l.*, c.name as categoryName, u.full_name as sellerName,
              (SELECT image_url FROM stu_listing_db.listing_images WHERE listing_id = l.id LIMIT 1) as primaryImageUrl
       FROM stu_interaction_db.favorites f
       JOIN stu_listing_db.listings l ON f.listing_id = l.id
       LEFT JOIN stu_listing_db.categories c ON l.category_id = c.id
       LEFT JOIN stu_identity_db.users u ON l.seller_id = u.id
       WHERE f.user_id = ? ORDER BY f.id DESC`,
      [req.user.id]
    );
    return success(res, rows);
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

app.post('/api/v1/favorites/:listingId', authenticateToken, async (req, res) => {
  try {
    await pool.query(
      'INSERT IGNORE INTO stu_interaction_db.favorites (user_id, listing_id) VALUES (?, ?)',
      [req.user.id, req.params.listingId]
    );
    return success(res, { favorited: true }, 'Đã thêm vào danh sách yêu thích!');
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

app.delete('/api/v1/favorites/:listingId', authenticateToken, async (req, res) => {
  try {
    await pool.query(
      'DELETE FROM stu_interaction_db.favorites WHERE user_id = ? AND listing_id = ?',
      [req.user.id, req.params.listingId]
    );
    return success(res, { favorited: false }, 'Đã xóa khỏi danh sách yêu thích!');
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// ==========================================
// 5. MESSAGES & 1-ON-1 CHAT
// ==========================================

// Get user conversations
app.get('/api/v1/conversations', authenticateToken, async (req, res) => {
  try {
    const currentUserId = req.user.id;
    const [convs] = await pool.query(
      `SELECT c.id, c.listing_id as listingId, c.buyer_id as buyerId, c.seller_id as sellerId,
              c.last_message_at as lastMessageAt, c.created_at as createdAt,
              l.title as listingTitle, l.price as listingPrice,
              (SELECT image_url FROM stu_listing_db.listing_images WHERE listing_id = l.id LIMIT 1) as listingImage,
              u1.full_name as buyerName, u1.student_id as buyerStudentCode,
              u2.full_name as sellerName, u2.student_id as sellerStudentCode,
              (SELECT content FROM stu_interaction_db.messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) as lastMessage,
              (SELECT created_at FROM stu_interaction_db.messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) as lastMessageTime
       FROM stu_interaction_db.conversations c
       LEFT JOIN stu_listing_db.listings l ON c.listing_id = l.id
       LEFT JOIN stu_identity_db.users u1 ON c.buyer_id = u1.id
       LEFT JOIN stu_identity_db.users u2 ON c.seller_id = u2.id
       WHERE c.buyer_id = ? OR c.seller_id = ?
       ORDER BY c.last_message_at DESC, c.id DESC`,
      [currentUserId, currentUserId]
    );

    const formatted = convs.map((c) => {
      const isBuyer = c.buyerId === currentUserId;
      const partnerName = isBuyer ? c.sellerName : c.buyerName;
      const partnerRole = isBuyer ? 'Người bán' : 'Người mua';
      const partnerCode = isBuyer ? c.sellerStudentCode : c.buyerStudentCode;
      return {
        ...c,
        isBuyer,
        partnerName: partnerName ? `${partnerName} (${partnerRole})` : (isBuyer ? 'Người bán STU' : 'Người mua STU'),
        rawPartnerName: partnerName || (isBuyer ? 'Người bán STU' : 'Người mua STU'),
        partnerRole,
        partnerCode,
        initial: (partnerName || 'SV').split(' ').pop().slice(0, 2).toUpperCase(),
        time: c.lastMessageTime
          ? new Date(c.lastMessageTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          : 'Mới tạo',
      };
    });

    return success(res, formatted);
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Create or get conversation for a listing
app.post('/api/v1/conversations', authenticateToken, requireVerifiedStudent, async (req, res) => {
  try {
    const { listingId } = req.body;
    if (!listingId) return failure(res, 'Vui lòng cung cấp mã sản phẩm (listingId)');

    const [listings] = await pool.query(
      `SELECT l.id, l.seller_id, l.title, l.price,
              (SELECT image_url FROM stu_listing_db.listing_images WHERE listing_id = l.id LIMIT 1) as listingImage,
              u.full_name as sellerName, u.student_id as sellerStudentCode
       FROM stu_listing_db.listings l
       LEFT JOIN stu_identity_db.users u ON l.seller_id = u.id
       WHERE l.id = ?`,
      [listingId]
    );

    if (listings.length === 0) return failure(res, 'Sản phẩm không tồn tại trên sàn STU', 404);
    const listing = listings[0];
    const buyerId = req.user.id;
    const sellerId = listing.seller_id;

    if (buyerId === sellerId) {
      return failure(res, 'Bạn không thể tự nhắn tin cho sản phẩm do chính bạn đăng bán');
    }

    // Check if conversation already exists
    const [existing] = await pool.query(
      `SELECT id FROM stu_interaction_db.conversations
       WHERE listing_id = ? AND buyer_id = ? AND seller_id = ?`,
      [listingId, buyerId, sellerId]
    );

    let convId;
    if (existing.length > 0) {
      convId = existing[0].id;
    } else {
      const [insertRes] = await pool.query(
        `INSERT INTO stu_interaction_db.conversations (listing_id, buyer_id, seller_id, last_message_at)
         VALUES (?, ?, ?, NOW())`,
        [listingId, buyerId, sellerId]
      );
      convId = insertRes.insertId;
    }

    return success(res, {
      id: convId,
      listingId: listing.id,
      buyerId,
      sellerId,
      listingTitle: listing.title,
      listingPrice: listing.price,
      listingImage: listing.listingImage,
      partnerName: `${listing.sellerName} (Người bán)`,
      isBuyer: true,
    }, 'Khởi tạo cuộc trò chuyện thành công');
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Get messages in a conversation
app.get('/api/v1/conversations/:id/messages', authenticateToken, async (req, res) => {
  try {
    const convId = req.params.id;
    const [convs] = await pool.query(
      'SELECT buyer_id, seller_id FROM stu_interaction_db.conversations WHERE id = ?',
      [convId]
    );
    if (convs.length === 0) return failure(res, 'Hội thoại không tồn tại', 404);
    const conv = convs[0];
    if (conv.buyer_id !== req.user.id && conv.seller_id !== req.user.id) {
      return failure(res, 'Bạn không có quyền truy cập hội thoại này', 403);
    }

    const [messages] = await pool.query(
      `SELECT m.id, m.conversation_id, m.sender_id, m.message_type, m.content as text,
              m.created_at, u.full_name as senderName
       FROM stu_interaction_db.messages m
       LEFT JOIN stu_identity_db.users u ON m.sender_id = u.id
       WHERE m.conversation_id = ?
       ORDER BY m.id ASC`,
      [convId]
    );

    const mapped = messages.map((m) => ({
      id: m.id,
      senderId: m.sender_id,
      sender: m.sender_id === req.user.id ? 'me' : 'them',
      senderName: m.senderName,
      messageType: m.message_type || 'TEXT',
      text: m.text,
      time: new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      createdAt: m.created_at,
    }));

    return success(res, mapped);
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Send a message (supports TEXT, IMAGE, LOCATION)
app.post('/api/v1/conversations/:id/messages', authenticateToken, requireVerifiedStudent, async (req, res) => {
  try {
    const convId = req.params.id;
    const { content, messageType = 'TEXT' } = req.body;
    if (!content || !String(content).trim()) {
      return failure(res, 'Nội dung tin nhắn không được để trống');
    }

    const allowedTypes = ['TEXT', 'IMAGE', 'LOCATION'];
    const safeType = allowedTypes.includes(String(messageType).toUpperCase())
      ? String(messageType).toUpperCase()
      : 'TEXT';

    const [convs] = await pool.query(
      `SELECT c.*, l.title as listingTitle
       FROM stu_interaction_db.conversations c
       LEFT JOIN stu_listing_db.listings l ON c.listing_id = l.id
       WHERE c.id = ?`,
      [convId]
    );
    if (convs.length === 0) return failure(res, 'Hội thoại không tồn tại', 404);
    const conv = convs[0];
    if (conv.buyer_id !== req.user.id && conv.seller_id !== req.user.id) {
      return failure(res, 'Bạn không có quyền gửi tin nhắn trong hội thoại này', 403);
    }

    const trimmedContent = String(content).trim();
    const [result] = await pool.query(
      `INSERT INTO stu_interaction_db.messages (conversation_id, sender_id, message_type, content)
       VALUES (?, ?, ?, ?)`,
      [convId, req.user.id, safeType, trimmedContent]
    );

    await pool.query('UPDATE stu_interaction_db.conversations SET last_message_at = NOW() WHERE id = ?', [convId]);

    // Send notification to recipient
    const recipientId = (conv.buyer_id === req.user.id) ? conv.seller_id : conv.buyer_id;
    const previewText = safeType === 'IMAGE' ? '[Hình ảnh đính kèm]' : trimmedContent.slice(0, 80);
    try {
      await pool.query(
        `INSERT INTO stu_interaction_db.notifications (user_id, title, content, type, link_url)
         VALUES (?, 'Tin nhắn trao đổi mới từ bạn học', ?, 'MESSAGE', '/messages')`,
        [recipientId, `${req.user.fullName} đã gửi tin nhắn: "${previewText}"`]
      );
    } catch (notifErr) {}

    return success(res, {
      id: result.insertId,
      conversationId: convId,
      senderId: req.user.id,
      sender: 'me',
      senderName: req.user.fullName,
      messageType: safeType,
      text: trimmedContent,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      createdAt: new Date().toISOString(),
    }, 'Gửi tin nhắn thành công');
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Clear conversation message history (participants only)
app.delete('/api/v1/conversations/:id/messages', authenticateToken, async (req, res) => {
  try {
    const convId = req.params.id;
    const [convs] = await pool.query(
      'SELECT buyer_id, seller_id FROM stu_interaction_db.conversations WHERE id = ?',
      [convId]
    );
    if (convs.length === 0) return failure(res, 'Hội thoại không tồn tại', 404);
    const conv = convs[0];
    if (conv.buyer_id !== req.user.id && conv.seller_id !== req.user.id) {
      return failure(res, 'Bạn không có quyền xóa lịch sử hội thoại này', 403);
    }

    await pool.query('DELETE FROM stu_interaction_db.messages WHERE conversation_id = ?', [convId]);
    return success(res, { conversationId: convId }, 'Đã xóa lịch sử tin nhắn trong cuộc trò chuyện này');
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// ==========================================
// 6. TRANSACTIONS & MEETUPS AT STU CAMPUS
// ==========================================

const STU_CAMPUS_KEYWORDS = [
  'stu', '180 cao lỗ', 'cao lỗ', 'sảnh a', 'sảnh b', 'sảnh c', 'sảnh', 'thư viện', 'căn tin', 'canteen',
  'xưởng', 'sân trường', 'sân bóng', 'cổng chính', 'cổng sau', 'khu a', 'khu b', 'khu c',
  'tòa nhà a', 'tòa nhà b', 'tòa nhà trung tâm', 'khuôn viên', 'ghế đá'
];

function isValidStuCampusLocation(loc) {
  if (!loc || !String(loc).trim()) return false;
  const lower = String(loc).toLowerCase();
  if (lower.includes('ngoài trường') || lower.includes('bên ngoài')) return false;
  return STU_CAMPUS_KEYWORDS.some((kw) => lower.includes(kw));
}

app.get('/api/v1/transactions', authenticateToken, async (req, res) => {
  try {
    const currentUserId = req.user.id;
    const [txs] = await pool.query(
      `SELECT t.*, l.title as listingTitle, l.price as listingOriginalPrice,
              (SELECT image_url FROM stu_listing_db.listing_images WHERE listing_id = l.id LIMIT 1) as listingImage,
              u1.full_name as buyerName, u1.student_id as buyerStudentCode,
              u2.full_name as sellerName, u2.student_id as sellerStudentCode,
              (SELECT COUNT(*) FROM stu_interaction_db.reviews rv WHERE rv.transaction_id = t.id AND rv.reviewer_id = ?) as hasReviewed
       FROM stu_transaction_db.transactions t
       LEFT JOIN stu_listing_db.listings l ON t.listing_id = l.id
       LEFT JOIN stu_identity_db.users u1 ON t.buyer_id = u1.id
       LEFT JOIN stu_identity_db.users u2 ON t.seller_id = u2.id
       WHERE t.buyer_id = ? OR t.seller_id = ?
       ORDER BY t.id DESC`,
      [currentUserId, currentUserId, currentUserId]
    );

    const formatted = txs.map((t) => {
      const isBuyer = t.buyer_id === currentUserId;
      const partnerName = isBuyer
        ? (t.sellerName ? `${t.sellerName} (${t.sellerStudentCode || 'Người bán'})` : 'Người bán STU')
        : (t.buyerName ? `${t.buyerName} (${t.buyerStudentCode || 'Người mua'})` : 'Người mua STU');
      return {
        ...t,
        isBuyer,
        partnerName,
        hasReviewed: Number(t.hasReviewed || 0) > 0,
      };
    });

    return success(res, formatted);
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Transaction Timeline
app.get('/api/v1/transactions/:id/timeline', authenticateToken, async (req, res) => {
  try {
    const txId = req.params.id;
    const [txRows] = await pool.query('SELECT buyer_id, seller_id FROM stu_transaction_db.transactions WHERE id = ?', [txId]);
    if (txRows.length === 0) return failure(res, 'Không tìm thấy giao dịch', 404);
    const tx = txRows[0];
    const isStaff = req.user.role === 'MODERATOR' || req.user.role === 'ADMIN';
    if (!isStaff && tx.buyer_id !== req.user.id && tx.seller_id !== req.user.id) {
      return failure(res, 'Bạn không có quyền xem tiến trình giao dịch này', 403);
    }

    const [timeline] = await pool.query(
      `SELECT tl.id, tl.transaction_id as transactionId, tl.status, tl.note, tl.actor_id as actorId,
              tl.created_at as createdAt, u.full_name as actorName, u.role as actorRole
       FROM stu_transaction_db.transaction_timeline tl
       LEFT JOIN stu_identity_db.users u ON tl.actor_id = u.id
       WHERE tl.transaction_id = ?
       ORDER BY tl.id ASC`,
      [txId]
    );
    return success(res, timeline);
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

app.patch('/api/v1/transactions/:id/status', authenticateToken, requireVerifiedStudent, async (req, res) => {
  try {
    const { status, cancelReason, note } = req.body;
    const txId = req.params.id;

    const validStatuses = ['REQUESTED', 'ACCEPTED', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'DISPUTED'];
    if (!validStatuses.includes(status)) {
      return failure(res, 'Trạng thái giao dịch không hợp lệ', 400);
    }

    const [txRows] = await pool.query(
      `SELECT t.*, l.title as listingTitle
       FROM stu_transaction_db.transactions t
       LEFT JOIN stu_listing_db.listings l ON t.listing_id = l.id
       WHERE t.id = ?`,
      [txId]
    );
    if (txRows.length === 0) return failure(res, 'Không tìm thấy giao dịch', 404);
    const tx = txRows[0];

    const isStaff = req.user.role === 'MODERATOR' || req.user.role === 'ADMIN';
    if (!isStaff && tx.buyer_id !== req.user.id && tx.seller_id !== req.user.id) {
      return failure(res, 'Bạn không có quyền cập nhật giao dịch này', 403);
    }

    if (status === 'CANCELLED') {
      await pool.query(
        'UPDATE stu_transaction_db.transactions SET status = ?, cancel_reason = ? WHERE id = ?',
        [status, cancelReason || note || 'Sinh viên hủy lịch hẹn', txId]
      );
    } else {
      await pool.query(
        'UPDATE stu_transaction_db.transactions SET status = ? WHERE id = ?',
        [status, txId]
      );
    }

    // Sync listing status
    if (status === 'ACCEPTED' || status === 'CONFIRMED') {
      await pool.query('UPDATE stu_listing_db.listings SET status = ? WHERE id = ?', ['TRADING', tx.listing_id]);
    } else if (status === 'COMPLETED') {
      await pool.query('UPDATE stu_listing_db.listings SET status = ? WHERE id = ?', ['SOLD', tx.listing_id]);
    } else if (status === 'CANCELLED') {
      await pool.query('UPDATE stu_listing_db.listings SET status = ? WHERE id = ?', ['ACTIVE', tx.listing_id]);
    }

    // Record timeline entry
    const defaultNoteMap = {
      ACCEPTED: `${req.user.fullName} đã đồng ý lịch hẹn gặp giao dịch tại STU`,
      CONFIRMED: `${req.user.fullName} đã xác nhận sẵn sàng gặp trao đổi`,
      COMPLETED: `${req.user.fullName} xác nhận đã hoàn tất trao đổi trực tiếp tại STU`,
      CANCELLED: `${req.user.fullName} đã hủy giao dịch${cancelReason ? `: ${cancelReason}` : ''}`,
      DISPUTED: `${req.user.fullName} đã đánh dấu tranh chấp cần Kiểm duyệt viên hỗ trợ`,
    };
    try {
      await pool.query(
        `INSERT INTO stu_transaction_db.transaction_timeline (transaction_id, status, note, actor_id)
         VALUES (?, ?, ?, ?)`,
        [txId, status, note || cancelReason || defaultNoteMap[status] || `Cập nhật trạng thái ${status}`, req.user.id]
      );
    } catch (tlErr) {
      console.warn('Timeline insert warning:', tlErr.message);
    }

    // Notify counterpart
    const counterpartId = req.user.id === tx.buyer_id ? tx.seller_id : tx.buyer_id;
    try {
      await pool.query(
        `INSERT INTO stu_interaction_db.notifications (user_id, title, content, type, link_url)
         VALUES (?, ?, ?, 'TRANSACTION', '/transactions')`,
        [
          counterpartId,
          `Cập nhật giao dịch ${tx.transaction_code}`,
          `${defaultNoteMap[status] || `Trạng thái mới: ${status}`} cho sản phẩm "${tx.listingTitle || '#' + tx.listing_id}".`,
        ]
      );
    } catch (e) {}

    return success(res, { id: txId, status }, 'Cập nhật trạng thái giao dịch thành công!');
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// ==========================================
// 7. BILLING & BOOST PACKAGES
// ==========================================

app.get('/api/v1/billing/packages', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM stu_billing_db.fee_packages WHERE is_active = 1 ORDER BY price ASC');
    return success(res, rows);
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

app.post('/api/v1/billing/boost', authenticateToken, requireVerifiedStudent, async (req, res) => {
  try {
    const { listingId, packageId } = req.body;
    if (!listingId) {
      return failure(res, 'Vui lòng chọn tin đăng cần đẩy nổi bật', 400);
    }

    const [listingRows] = await pool.query(
      'SELECT id, seller_id, title, status FROM stu_listing_db.listings WHERE id = ?',
      [listingId]
    );
    if (listingRows.length === 0) return failure(res, 'Không tìm thấy tin đăng cần đẩy nổi bật', 404);
    if (listingRows[0].seller_id !== req.user.id && req.user.role !== 'ADMIN') {
      return failure(res, 'Bạn chỉ có thể mua gói đẩy tin cho bài đăng của chính mình', 403);
    }

    const [pkgRows] = await pool.query(
      'SELECT id, package_code, name, price, duration_days FROM stu_billing_db.fee_packages WHERE id = ? AND is_active = 1',
      [packageId || 3]
    );
    if (pkgRows.length === 0) {
      return failure(res, 'Gói dịch vụ không tồn tại hoặc đã ngừng áp dụng', 404);
    }
    const pkg = pkgRows[0];
    const durationDays = Math.max(1, parseInt(pkg.duration_days, 10) || 7);
    const amount = Number(pkg.price || 0);

    const invCode = 'INV-STU-' + Date.now().toString().slice(-6);
    await pool.query(
      `INSERT INTO stu_billing_db.invoices (invoice_code, user_id, listing_id, package_id, amount, status, paid_at)
       VALUES (?, ?, ?, ?, ?, 'PAID', NOW())`,
      [invCode, req.user.id, listingId, pkg.id, amount]
    );

    await pool.query(
      `UPDATE stu_listing_db.listings
       SET is_boosted = 1, boosted_until = DATE_ADD(NOW(), INTERVAL ? DAY)
       WHERE id = ?`,
      [durationDays, listingId]
    );

    try {
      await pool.query(
        `INSERT INTO stu_interaction_db.notifications (user_id, title, content, type, link_url)
         VALUES (?, 'Kích hoạt gói Đẩy tin nổi bật STU', ?, 'SYSTEM', '/my-listings')`,
        [
          req.user.id,
          `Hóa đơn ${invCode}: Gói "${pkg.name}" (${amount.toLocaleString('vi-VN')} đ / ${durationDays} ngày) cho tin "${listingRows[0].title}" đã được kích hoạt.`,
        ]
      );
    } catch (e) {}

    return success(res, {
      invoiceCode: invCode,
      listingId,
      packageName: pkg.name,
      amount,
      durationDays,
    }, 'Kích hoạt gói đẩy tin nổi bật thành công!');
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

app.post('/api/v1/transactions', authenticateToken, requireVerifiedStudent, async (req, res) => {
  try {
    const { listingId, agreedPrice, meetingLocation, meetingTime, transactionType = 'BUY_SELL' } = req.body;
    if (!listingId) return failure(res, 'Thiếu thông tin sản phẩm cần hẹn gặp', 400);

    const [listings] = await pool.query(
      'SELECT id, seller_id, title, price, status FROM stu_listing_db.listings WHERE id = ?',
      [listingId]
    );
    if (listings.length === 0) return failure(res, 'Không tìm thấy sản phẩm', 404);
    const listing = listings[0];

    if (listing.seller_id === req.user.id) {
      return failure(res, 'Bạn không thể tự tạo yêu cầu giao dịch cho tin đăng của chính mình', 400);
    }

    if (listing.status !== 'ACTIVE' && listing.status !== 'PUBLISHED') {
      return failure(res, 'Sản phẩm này hiện không ở trạng thái sẵn sàng giao dịch', 400);
    }

    const finalLocation = (meetingLocation && String(meetingLocation).trim()) || 'Sảnh A - Tòa nhà Trung tâm STU';
    if (!isValidStuCampusLocation(finalLocation)) {
      return failure(
        res,
        'Địa điểm hẹn gặp bắt buộc phải nằm trong khuôn viên Trường ĐH Công nghệ Sài Gòn - STU (180 Cao Lỗ, Sảnh A/B/C, Thư viện, Căn tin, Xưởng thực hành...)',
        400
      );
    }

    const parsedPrice = agreedPrice !== undefined && agreedPrice !== '' ? Number(agreedPrice) : Number(listing.price || 0);
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      return failure(res, 'Mức giá thỏa thuận không hợp lệ', 400);
    }

    const txCode = 'TX-STU-' + Date.now().toString().slice(-6);
    const safeType = ['BUY_SELL', 'EXCHANGE', 'GIVEAWAY'].includes(transactionType) ? transactionType : 'BUY_SELL';
    const parsedTime = meetingTime ? new Date(meetingTime) : new Date(Date.now() + 24 * 60 * 60 * 1000);

    const [result] = await pool.query(
      `INSERT INTO stu_transaction_db.transactions
       (transaction_code, listing_id, buyer_id, seller_id, agreed_price, transaction_type, meeting_location, meeting_time, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'REQUESTED')`,
      [txCode, listingId, req.user.id, listing.seller_id, parsedPrice, safeType, finalLocation, parsedTime]
    );

    try {
      await pool.query(
        `INSERT INTO stu_transaction_db.transaction_timeline (transaction_id, status, note, actor_id)
         VALUES (?, 'REQUESTED', ?, ?)`,
        [result.insertId, `${req.user.fullName} gửi đề nghị hẹn gặp tại ${finalLocation}`, req.user.id]
      );
    } catch (tlErr) {}

    try {
      await pool.query(
        `INSERT INTO stu_interaction_db.notifications (user_id, title, content, type, link_url)
         VALUES (?, 'Đề nghị hẹn gặp giao dịch mới tại STU', ?, 'TRANSACTION', '/transactions')`,
        [
          listing.seller_id,
          `${req.user.fullName} muốn hẹn gặp cho món đồ "${listing.title}" tại ${finalLocation} (${parsedPrice.toLocaleString('vi-VN')} đ).`,
        ]
      );
    } catch (e) {}

    return success(res, { id: result.insertId, transactionCode: txCode }, 'Đã gửi đề nghị hẹn gặp giao dịch tại STU!', 201);
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// ==========================================
// NOTIFICATIONS API ENDPOINTS
// ==========================================

// Get Notifications for Current Student
app.get('/api/v1/notifications', authenticateToken, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT * FROM stu_interaction_db.notifications
       WHERE user_id = ?
       ORDER BY created_at DESC`,
      [req.user.id]
    );

    const [unreadResult] = await pool.query(
      `SELECT count(*) as unreadCount FROM stu_interaction_db.notifications
       WHERE user_id = ? AND is_read = 0`,
      [req.user.id]
    );

    return success(res, {
      notifications: rows,
      unreadCount: unreadResult[0].unreadCount || 0,
    });
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Mark Single Notification as Read
app.patch('/api/v1/notifications/:id/read', authenticateToken, async (req, res) => {
  try {
    await pool.query(
      'UPDATE stu_interaction_db.notifications SET is_read = 1 WHERE id = ? AND user_id = ?',
      [req.params.id, req.user.id]
    );
    return success(res, { id: req.params.id, is_read: 1 }, 'Đã đánh dấu đã đọc');
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Mark All Notifications as Read
app.patch('/api/v1/notifications/mark-all-read', authenticateToken, async (req, res) => {
  try {
    await pool.query(
      'UPDATE stu_interaction_db.notifications SET is_read = 1 WHERE user_id = ?',
      [req.user.id]
    );
    return success(res, null, 'Đã đánh dấu tất cả là đã đọc');
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Delete Notification
app.delete('/api/v1/notifications/:id', authenticateToken, async (req, res) => {
  try {
    await pool.query(
      'DELETE FROM stu_interaction_db.notifications WHERE id = ? AND user_id = ?',
      [req.params.id, req.user.id]
    );
    return success(res, null, 'Đã xóa thông báo');
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// ==========================================
// REPORTS & REVIEWS API ENDPOINTS
// ==========================================

// Submit Violation Report (with target validation, anti-self-report & duplicate report guard)
app.post('/api/v1/reports', authenticateToken, async (req, res) => {
  try {
    const { targetType = 'LISTING', targetId, reason = 'SPAM', details, evidenceImageUrl } = req.body;
    const cleanTargetType = String(targetType || 'LISTING').toUpperCase();
    const numTargetId = Number(targetId);
    const cleanDetails = String(details || '').trim();

    if (!['LISTING', 'USER', 'COMMENT', 'MESSAGE'].includes(cleanTargetType)) {
      return failure(res, 'Loại đối tượng báo cáo không hợp lệ', 400);
    }
    if (!Number.isInteger(numTargetId) || numTargetId <= 0) {
      return failure(res, 'Mã đối tượng cần báo cáo vi phạm không hợp lệ', 400);
    }
    if (!cleanDetails || cleanDetails.length < 10 || cleanDetails.length > 2000) {
      return failure(res, 'Vui lòng mô tả chi tiết bằng chứng vi phạm (tối thiểu 10 ký tự, tối đa 2000 ký tự)', 400);
    }

    const allowedReasons = ['SPAM', 'PROHIBITED_GOODS', 'FRAUD_SCAM', 'OFFENSIVE_CONTENT', 'INAPPROPRIATE_BEHAVIOR', 'OTHER'];
    if (!allowedReasons.includes(reason)) {
      return failure(res, 'Lý do báo cáo vi phạm không hợp lệ', 400);
    }

    // Optional evidence image URL validation (allowed to be empty/null)
    let cleanEvidenceUrl = null;
    if (evidenceImageUrl !== undefined && evidenceImageUrl !== null && String(evidenceImageUrl).trim() !== '') {
      const candidate = String(evidenceImageUrl).trim();
      if (candidate.length > 500 || !/^(https?:\/\/|\/api\/v1\/uploads\/)/i.test(candidate)) {
        return failure(
          res,
          'Đường dẫn ảnh bằng chứng không hợp lệ! Vui lòng tải ảnh từ thiết bị hoặc cung cấp URL http(s) tối đa 500 ký tự.',
          400
        );
      }
      cleanEvidenceUrl = candidate;
    }

    // Prevent self-reporting & verify target exists
    if (cleanTargetType === 'USER') {
      if (numTargetId === req.user.id) {
        return failure(res, 'Bạn không thể tự báo cáo tài khoản của chính mình (CANNOT_REPORT_SELF)', 400);
      }
      const [uRows] = await pool.query('SELECT id FROM stu_identity_db.users WHERE id = ?', [numTargetId]);
      if (uRows.length === 0) return failure(res, 'Không tìm thấy tài khoản sinh viên cần báo cáo', 404);
    } else if (cleanTargetType === 'LISTING') {
      const [listingRows] = await pool.query('SELECT seller_id, title FROM stu_listing_db.listings WHERE id = ?', [numTargetId]);
      if (listingRows.length === 0) return failure(res, 'Không tìm thấy tin đăng cần báo cáo', 404);
      if (listingRows[0].seller_id === req.user.id) {
        return failure(res, 'Bạn không thể tự báo cáo tin đăng của chính mình (CANNOT_REPORT_SELF)', 400);
      }
    }

    // Duplicate open report guard (prevent spamming multiple pending reports for same target)
    const [dupReports] = await pool.query(
      `SELECT id FROM stu_moderation_db.reports
       WHERE reporter_id = ? AND target_type = ? AND target_id = ? AND status IN ('PENDING', 'INVESTIGATING')
       LIMIT 1`,
      [req.user.id, cleanTargetType, numTargetId]
    );
    if (dupReports.length > 0) {
      return failure(
        res,
        'Bạn đã gửi báo cáo vi phạm cho đối tượng này và hồ sơ đang chờ Ban Kiểm Duyệt STU xử lý!',
        409
      );
    }

    const [result] = await pool.query(
      `INSERT INTO stu_moderation_db.reports
       (reporter_id, target_type, target_id, reason, details, evidence_image_url, status)
       VALUES (?, ?, ?, ?, ?, ?, 'PENDING')`,
      [req.user.id, cleanTargetType, numTargetId, reason, cleanDetails, cleanEvidenceUrl]
    );

    // Notify moderators
    try {
      const [mods] = await pool.query("SELECT id FROM stu_identity_db.users WHERE role IN ('MODERATOR', 'ADMIN') AND status = 'ACTIVE'");
      for (const m of mods) {
        await pool.query(
          `INSERT INTO stu_interaction_db.notifications (user_id, title, content, type, link_url)
           VALUES (?, 'Có báo cáo vi phạm mới cần xử lý', ?, 'WARNING', '/moderator/reports')`,
          [m.id, `${req.user.fullName} vừa báo cáo ${cleanTargetType} #${numTargetId} với lý do ${reason}.`]
        );
      }
    } catch (e) {}

    return success(
      res,
      { id: result.insertId, evidenceImageUrl: cleanEvidenceUrl },
      'Đã gửi báo cáo vi phạm đến Ban Kiểm Duyệt STU!',
      201
    );
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Get Single Report Detail (accessible by reporter, affected listing/user, or MODERATOR/ADMIN)
app.get('/api/v1/reports/:id', authenticateToken, async (req, res) => {
  try {
    const reportId = Number(req.params.id);
    if (!Number.isInteger(reportId) || reportId <= 0) {
      return failure(res, 'Mã báo cáo vi phạm không hợp lệ', 400);
    }

    const [rows] = await pool.query(
      `SELECT r.*, u.full_name as reporterName, u.student_id as reporterStudentCode,
              l.title as listingTitle, l.price as listingPrice, l.status as listingStatus, l.seller_id as listingSellerId,
              su.full_name as targetUserName, su.student_id as targetUserStudentCode,
              mu.full_name as moderatorName
       FROM stu_moderation_db.reports r
       LEFT JOIN stu_identity_db.users u ON r.reporter_id = u.id
       LEFT JOIN stu_listing_db.listings l ON r.target_type = 'LISTING' AND r.target_id = l.id
       LEFT JOIN stu_identity_db.users su ON (r.target_type = 'USER' AND r.target_id = su.id) OR (r.target_type = 'LISTING' AND l.seller_id = su.id)
       LEFT JOIN stu_identity_db.users mu ON r.assigned_moderator_id = mu.id
       WHERE r.id = ?
       LIMIT 1`,
      [reportId]
    );
    if (rows.length === 0) {
      return failure(res, 'Không tìm thấy hồ sơ báo cáo vi phạm', 404);
    }

    const rep = rows[0];
    const isStaff = req.user.role === 'MODERATOR' || req.user.role === 'ADMIN';
    const isReporter = Number(rep.reporter_id) === Number(req.user.id);
    const isAffectedTarget =
      (rep.target_type === 'USER' && Number(rep.target_id) === Number(req.user.id)) ||
      (rep.target_type === 'LISTING' && Number(rep.listingSellerId) === Number(req.user.id));

    if (!isStaff && !isReporter && !isAffectedTarget) {
      return failure(res, 'Bạn không có quyền xem chi tiết hồ sơ báo cáo này', 403);
    }

    return success(res, rep);
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Moderator: Get all reports
app.get('/api/v1/moderation/reports', authenticateToken, requireRole('MODERATOR', 'ADMIN'), async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT r.*, u.full_name as reporterName, u.student_id as reporterStudentCode,
             l.title as listingTitle, l.seller_id as listingSellerId,
             su.full_name as targetUserName, su.student_id as targetUserStudentCode, su.role as targetUserRole,
             mu.full_name as moderatorName
      FROM stu_moderation_db.reports r
      LEFT JOIN stu_identity_db.users u ON r.reporter_id = u.id
      LEFT JOIN stu_listing_db.listings l ON r.target_type = 'LISTING' AND r.target_id = l.id
      LEFT JOIN stu_identity_db.users su ON (r.target_type = 'USER' AND r.target_id = su.id) OR (r.target_type = 'LISTING' AND l.seller_id = su.id)
      LEFT JOIN stu_identity_db.users mu ON r.assigned_moderator_id = mu.id
      ORDER BY CASE WHEN r.status = 'PENDING' THEN 0 WHEN r.status = 'INVESTIGATING' THEN 1 ELSE 2 END ASC, r.id DESC
    `);
    return success(res, rows);
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Moderator: Resolve Report with full enforcement, duplicate-close & privilege protection guards
app.patch('/api/v1/moderation/reports/:id', authenticateToken, requireRole('MODERATOR', 'ADMIN'), async (req, res) => {
  try {
    const reportId = Number(req.params.id);
    if (!Number.isInteger(reportId) || reportId <= 0) {
      return failure(res, 'Mã báo cáo vi phạm không hợp lệ', 400);
    }

    const { status = 'RESOLVED', resolutionAction = 'WARNING_SENT', resolutionNotes = '', forwardToCtsv = false } = req.body;

    const validStatuses = ['INVESTIGATING', 'RESOLVED', 'DISMISSED'];
    if (!validStatuses.includes(status)) {
      return failure(res, 'Trạng thái xử lý báo cáo không hợp lệ', 400);
    }

    const validInputActions = ['NO_ACTION', 'WARNING_SENT', 'CONTENT_REMOVED', 'USER_TEMPORARILY_BANNED', 'USER_PERMANENTLY_BANNED', 'FORWARDED_CTSV'];
    if (!validInputActions.includes(resolutionAction)) {
      return failure(res, 'Hình thức xử lý vi phạm không hợp lệ', 400);
    }

    const [repRows] = await pool.query('SELECT * FROM stu_moderation_db.reports WHERE id = ?', [reportId]);
    if (repRows.length === 0) return failure(res, 'Không tìm thấy hồ sơ báo cáo vi phạm', 404);
    const report = repRows[0];

    // Guard: Prevent overwriting/re-penalizing an already closed report
    if (['RESOLVED', 'DISMISSED'].includes(report.status)) {
      return failure(
        res,
        'Hồ sơ báo cáo vi phạm này đã được xử lý hoàn tất trước đó, không thể xử lý lặp lại!',
        409
      );
    }

    const cleanNotes = String(resolutionNotes || '').trim();
    const isPunitive = ['CONTENT_REMOVED', 'USER_TEMPORARILY_BANNED', 'USER_PERMANENTLY_BANNED', 'FORWARDED_CTSV'].includes(resolutionAction);
    if (isPunitive && cleanNotes.length < 5) {
      return failure(
        res,
        'Vui lòng nhập lý do / ghi chú xử lý chi tiết (tối thiểu 5 ký tự) khi gỡ bài, khóa tài khoản hoặc chuyển Phòng CTSV.',
        400
      );
    }

    const validDbActions = ['NO_ACTION', 'WARNING_SENT', 'CONTENT_REMOVED', 'USER_TEMPORARILY_BANNED', 'USER_PERMANENTLY_BANNED'];
    const dbAction = validDbActions.includes(resolutionAction) ? resolutionAction : 'WARNING_SENT';

    // Find offending user ID & verify privilege hierarchy BEFORE mutating DB
    let offendingUserId = null;
    let offendingListingTitle = null;
    if (report.target_type === 'LISTING') {
      const [lRows] = await pool.query('SELECT seller_id, title FROM stu_listing_db.listings WHERE id = ?', [report.target_id]);
      if (lRows.length > 0) {
        offendingUserId = lRows[0].seller_id;
        offendingListingTitle = lRows[0].title;
      }
    } else if (report.target_type === 'USER') {
      offendingUserId = report.target_id;
    }

    if (offendingUserId && (dbAction === 'USER_TEMPORARILY_BANNED' || dbAction === 'USER_PERMANENTLY_BANNED')) {
      if (Number(offendingUserId) === req.user.id) {
        return failure(res, 'Bạn không thể tự khóa tài khoản của chính mình qua quy trình báo cáo!', 403);
      }
      const [offRows] = await pool.query('SELECT id, role FROM stu_identity_db.users WHERE id = ?', [offendingUserId]);
      if (offRows.length > 0) {
        if (offRows[0].role === 'ADMIN') {
          return failure(res, 'Không thể khóa tài khoản Quản trị viên (ADMIN) từ chức năng xử lý báo cáo vi phạm!', 403);
        }
        if (req.user.role === 'MODERATOR' && offRows[0].role === 'MODERATOR') {
          return failure(res, 'Kiểm duyệt viên không có quyền khóa tài khoản của Kiểm duyệt viên khác; vui lòng chuyển Quản trị viên xử lý!', 403);
        }
      }
    }

    const finalNotes = (resolutionAction === 'FORWARDED_CTSV' || forwardToCtsv)
      ? `[Chuyển hồ sơ Phòng Công tác Sinh viên STU] ${cleanNotes || 'Vi phạm nghiêm trọng cần Phòng CTSV xác minh.'}`
      : (cleanNotes || `Đã xử lý bởi ${req.user.fullName}`);

    await pool.query(
      `UPDATE stu_moderation_db.reports
       SET status = ?, assigned_moderator_id = ?, resolution_action = ?, resolution_notes = ?,
           resolved_at = CASE WHEN ? IN ('RESOLVED', 'DISMISSED') THEN NOW() ELSE resolved_at END
       WHERE id = ?`,
      [status, req.user.id, dbAction, finalNotes, status, reportId]
    );

    // Execute enforcement actions only when RESOLVED
    if (status === 'RESOLVED') {
      if (dbAction === 'CONTENT_REMOVED' && report.target_type === 'LISTING') {
        await pool.query("UPDATE stu_listing_db.listings SET status = 'HIDDEN' WHERE id = ?", [report.target_id]);
        if (offendingUserId) {
          try {
            await pool.query(
              `INSERT INTO stu_interaction_db.notifications (user_id, title, content, type, link_url)
               VALUES (?, 'Tin đăng của bạn đã bị gỡ do vi phạm quy chế STU', ?, 'WARNING', '/my-listings')`,
              [
                offendingUserId,
                `Tin đăng "${offendingListingTitle || `#${report.target_id}`}" đã bị Ban Kiểm Duyệt STU gỡ khỏi sàn theo hồ sơ báo cáo #${reportId}. Lý do: ${finalNotes}`,
              ]
            );
          } catch (e) {}
        }
      }

      if (offendingUserId && (dbAction === 'WARNING_SENT' || dbAction === 'USER_TEMPORARILY_BANNED' || dbAction === 'USER_PERMANENTLY_BANNED')) {
        const penaltyType = dbAction === 'USER_PERMANENTLY_BANNED'
          ? 'PERMANENT_BAN'
          : dbAction === 'USER_TEMPORARILY_BANNED'
          ? 'TEMPORARY_BAN'
          : 'WARNING';
        const durationDays = penaltyType === 'TEMPORARY_BAN' ? 7 : null;
        const expiresAt = penaltyType === 'TEMPORARY_BAN' ? new Date(Date.now() + 7 * 86400000) : null;

        await pool.query(
          `INSERT INTO stu_moderation_db.penalties (user_id, report_id, penalty_type, reason, duration_days, issued_by, expires_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [offendingUserId, reportId, penaltyType, finalNotes.slice(0, 250), durationDays, req.user.id, expiresAt]
        );

        if (penaltyType === 'TEMPORARY_BAN' || penaltyType === 'PERMANENT_BAN') {
          await pool.query("UPDATE stu_identity_db.users SET status = 'LOCKED' WHERE id = ?", [offendingUserId]);
          await pool.query("UPDATE stu_listing_db.listings SET status = 'HIDDEN' WHERE seller_id = ? AND status = 'ACTIVE'", [offendingUserId]);
        }

        try {
          await pool.query(
            `INSERT INTO stu_interaction_db.notifications (user_id, title, content, type, link_url)
             VALUES (?, ?, ?, 'WARNING', '/profile')`,
            [
              offendingUserId,
              penaltyType === 'WARNING' ? 'Cảnh cáo vi phạm từ Ban Kiểm Duyệt STU' : 'Tài khoản bị hạn chế do vi phạm quy chế STU',
              finalNotes,
            ]
          );
        } catch (e) {}
      }
    }

    // Notify reporter
    try {
      await pool.query(
        `INSERT INTO stu_interaction_db.notifications (user_id, title, content, type, link_url)
         VALUES (?, 'Báo cáo vi phạm của bạn đã được cập nhật', ?, 'SYSTEM', '/notifications')`,
        [report.reporter_id, `Ban Kiểm Duyệt STU đã cập nhật báo cáo #${reportId} (${status}). Ghi chú: ${finalNotes}`]
      );
    } catch (e) {}

    const logAction = resolutionAction === 'FORWARDED_CTSV'
      ? 'FORWARD_CTSV'
      : status === 'INVESTIGATING'
      ? 'INVESTIGATE_REPORT'
      : `RESOLVE_REPORT_${dbAction}`;
    await recordModerationLog({
      moderatorId: req.user.id,
      actionType: logAction,
      targetType: report.target_type,
      targetId: report.target_id,
      reason: `Báo cáo #${reportId}: ${finalNotes}`,
    });
    await recordAuditLog({
      actorId: req.user.id,
      actorName: req.user.fullName,
      actorRole: req.user.role,
      action: logAction,
      targetType: 'REPORT',
      targetId: reportId,
      details: `${req.user.fullName} xử lý báo cáo #${reportId} (${status} / ${resolutionAction}): ${finalNotes}`,
    });

    return success(res, { id: reportId, status, resolutionAction: dbAction }, 'Đã xử lý báo cáo vi phạm thành công!');
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Submit Transaction Review (strictly requires COMPLETED, participant, valid integer rating 1-5, comment 5-1000 chars, keyword check, anti-self & 1 review per transaction)
app.post('/api/v1/transactions/:id/reviews', authenticateToken, requireVerifiedStudent, async (req, res) => {
  try {
    const txId = Number(req.params.id);
    if (!Number.isInteger(txId) || txId <= 0) {
      return failure(res, 'Mã giao dịch không hợp lệ', 400);
    }

    const { rating, comment } = req.body;
    const numRating = typeof rating === 'string' && rating.trim() === '' ? NaN : Number(rating);
    if (rating === null || rating === undefined || !Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
      return failure(res, 'Số sao đánh giá không hợp lệ! Vui lòng chọn số nguyên từ 1 đến 5 sao.', 400);
    }

    const cleanComment = String(comment || '').trim();
    if (cleanComment.length < 5 || cleanComment.length > 1000) {
      return failure(
        res,
        'Vui lòng nhập nhận xét chi tiết về đối tác và sản phẩm (tối thiểu 5 ký tự, tối đa 1000 ký tự).',
        400
      );
    }

    const { matchedAutoReject } = await screenForbiddenKeywords(cleanComment);
    if (matchedAutoReject) {
      return failure(
        res,
        `Nội dung đánh giá vi phạm quy chế STU: chứa từ khóa bị cấm "${matchedAutoReject.keyword}". Vui lòng chỉnh sửa trước khi gửi.`,
        400
      );
    }

    const [txs] = await pool.query(
      'SELECT id, seller_id, buyer_id, status FROM stu_transaction_db.transactions WHERE id = ?',
      [txId]
    );
    if (txs.length === 0) return failure(res, 'Không tìm thấy giao dịch cần đánh giá', 404);
    const tx = txs[0];

    if (req.user.id !== tx.buyer_id && req.user.id !== tx.seller_id) {
      return failure(res, 'Bạn không phải thành viên của giao dịch này', 403);
    }
    if (tx.status !== 'COMPLETED') {
      return failure(res, 'Chỉ có thể gửi đánh giá sau khi giao dịch đã hoàn tất (COMPLETED)', 400);
    }

    const revieweeId = req.user.id === tx.buyer_id ? tx.seller_id : tx.buyer_id;
    if (Number(revieweeId) === Number(req.user.id)) {
      return failure(res, 'Bạn không thể tự đánh giá chính mình!', 400);
    }

    const [dupRows] = await pool.query(
      'SELECT id FROM stu_interaction_db.reviews WHERE transaction_id = ? AND reviewer_id = ? LIMIT 1',
      [txId, req.user.id]
    );
    if (dupRows.length > 0) {
      return failure(res, 'Bạn đã gửi đánh giá cho giao dịch này trước đó rồi, không thể đánh giá trùng lặp!', 409);
    }

    let insertId = null;
    try {
      const [ins] = await pool.query(
        `INSERT INTO stu_interaction_db.reviews (reviewer_id, reviewee_id, transaction_id, rating, comment)
         VALUES (?, ?, ?, ?, ?)`,
        [req.user.id, revieweeId, txId, numRating, cleanComment]
      );
      insertId = ins.insertId;
    } catch (dupErr) {
      if (dupErr.code === 'ER_DUP_ENTRY') {
        return failure(res, 'Bạn đã gửi đánh giá cho giao dịch này trước đó rồi, không thể đánh giá trùng lặp!', 409);
      }
      throw dupErr;
    }

    try {
      await pool.query(
        `INSERT INTO stu_interaction_db.notifications (user_id, title, content, type, link_url)
         VALUES (?, 'Bạn nhận được đánh giá mới từ bạn học STU', ?, 'SYSTEM', '/profile')`,
        [revieweeId, `${req.user.fullName} đã đánh giá ${numRating}★ cho giao dịch vừa hoàn tất.`]
      );
    } catch (e) {}

    return success(
      res,
      { id: insertId, transactionId: txId, revieweeId, rating: numRating, comment: cleanComment },
      'Cảm ơn bạn đã gửi đánh giá đối tác sinh viên STU!',
      201
    );
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// ==========================================
// 8. MODERATOR ENDPOINTS (RBAC PROTECTED)
// ==========================================

// Moderator Real-Time Stats KPI
app.get('/api/v1/moderation/stats', authenticateToken, requireRole('MODERATOR', 'ADMIN'), async (req, res) => {
  try {
    const [verifRows] = await pool.query(`
      SELECT
        SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) as pendingVerifications,
        SUM(CASE WHEN status IN ('APPROVED', 'VERIFIED') THEN 1 ELSE 0 END) as approvedVerifications
      FROM stu_identity_db.user_verifications
    `);
    const [listingRows] = await pool.query(`
      SELECT
        SUM(CASE WHEN status = 'PENDING_APPROVAL' THEN 1 ELSE 0 END) as pendingListings,
        SUM(CASE WHEN price >= 10000000 AND status IN ('PENDING_APPROVAL', 'ACTIVE') THEN 1 ELSE 0 END) as abnormalPriceListings
      FROM stu_listing_db.listings
    `);
    const [reportRows] = await pool.query(`
      SELECT
        SUM(CASE WHEN status IN ('PENDING', 'INVESTIGATING') THEN 1 ELSE 0 END) as pendingReports,
        SUM(CASE WHEN status = 'RESOLVED' THEN 1 ELSE 0 END) as resolvedReports
      FROM stu_moderation_db.reports
    `);
    const [kwRows] = await pool.query(`
      SELECT COUNT(*) as totalKeywords, SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) as activeKeywords
      FROM stu_moderation_db.forbidden_keywords
    `);
    const [txRows] = await pool.query(`
      SELECT
        COUNT(*) as totalTransactions,
        SUM(CASE WHEN status IN ('REQUESTED', 'ACCEPTED', 'CONFIRMED') THEN 1 ELSE 0 END) as activeTransactions,
        SUM(CASE WHEN status = 'DISPUTED' THEN 1 ELSE 0 END) as disputedTransactions,
        SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) as completedTransactions
      FROM stu_transaction_db.transactions
    `);
    const [logRows] = await pool.query('SELECT COUNT(*) as totalModerationLogs FROM stu_moderation_db.moderation_audit_logs');

    return success(res, {
      pendingVerifications: Number(verifRows[0]?.pendingVerifications || 0),
      approvedVerifications: Number(verifRows[0]?.approvedVerifications || 0),
      pendingListings: Number(listingRows[0]?.pendingListings || 0),
      abnormalPriceListings: Number(listingRows[0]?.abnormalPriceListings || 0),
      pendingReports: Number(reportRows[0]?.pendingReports || 0),
      resolvedReports: Number(reportRows[0]?.resolvedReports || 0),
      totalKeywords: Number(kwRows[0]?.totalKeywords || 0),
      activeKeywords: Number(kwRows[0]?.activeKeywords || 0),
      totalTransactions: Number(txRows[0]?.totalTransactions || 0),
      activeTransactions: Number(txRows[0]?.activeTransactions || 0),
      disputedTransactions: Number(txRows[0]?.disputedTransactions || 0),
      completedTransactions: Number(txRows[0]?.completedTransactions || 0),
      totalModerationLogs: Number(logRows[0]?.totalModerationLogs || 0),
    });
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Get pending student verifications
app.get('/api/v1/students/verifications', authenticateToken, requireRole('MODERATOR', 'ADMIN'), async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT v.id, v.user_id as userId, v.student_card_image_url as evidenceReference,
             v.status, v.rejection_reason as rejectionReason, v.verified_at as verifiedAt,
             v.created_at as createdAt,
             u.full_name as fullName, u.student_id as studentCode, u.email, u.faculty,
             'MANUAL_REVIEW' as method
      FROM stu_identity_db.user_verifications v
      JOIN stu_identity_db.users u ON v.user_id = u.id
      ORDER BY CASE WHEN v.status = 'PENDING' THEN 0 ELSE 1 END ASC, v.id DESC
    `);
    return success(res, rows);
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Review student verification
app.patch('/api/v1/students/verifications/:id/review', authenticateToken, requireRole('MODERATOR', 'ADMIN'), async (req, res) => {
  try {
    const { status, note } = req.body;
    const verifId = req.params.id;
    const [vRows] = await pool.query(
      `SELECT v.*, u.full_name, u.student_id FROM stu_identity_db.user_verifications v
       JOIN stu_identity_db.users u ON v.user_id = u.id WHERE v.id = ?`,
      [verifId]
    );
    if (vRows.length === 0) return failure(res, 'Không tìm thấy hồ sơ xác minh', 404);
    const v = vRows[0];

    const normalizedStatus = status === 'VERIFIED' ? 'APPROVED' : status;
    await pool.query(
      `UPDATE stu_identity_db.user_verifications
       SET status = ?, rejection_reason = ?, verified_by = ?, verified_at = NOW()
       WHERE id = ?`,
      [normalizedStatus, normalizedStatus === 'REJECTED' ? (note || 'Ảnh thẻ sinh viên chưa rõ nét') : null, req.user.id, verifId]
    );

    try {
      await pool.query(
        `INSERT INTO stu_interaction_db.notifications (user_id, title, content, type, link_url)
         VALUES (?, ?, ?, 'VERIFICATION', '/profile')`,
        [
          v.user_id,
          normalizedStatus === 'APPROVED' ? 'Xác thực thẻ sinh viên STU thành công' : 'Hồ sơ xác minh thẻ sinh viên bị từ chối',
          normalizedStatus === 'APPROVED'
            ? `Hồ sơ xác minh MSSV ${v.student_id} của bạn đã được Ban Kiểm Duyệt STU phê duyệt. Bạn đã có huy hiệu "SV STU Đã xác minh".`
            : `Hồ sơ xác minh bị từ chối.${note ? ` Lý do: ${note}` : ' Vui lòng chụp rõ mặt trước thẻ sinh viên STU và gửi lại.'}`,
        ]
      );
    } catch (e) {}

    await recordModerationLog({
      moderatorId: req.user.id,
      actionType: normalizedStatus === 'APPROVED' ? 'VERIFY_STUDENT' : 'REJECT_VERIFICATION',
      targetType: 'USER',
      targetId: v.user_id,
      reason: note || `Duyệt hồ sơ thẻ sinh viên ${v.full_name} (${v.student_id}) -> ${normalizedStatus}`,
    });
    await recordAuditLog({
      actorId: req.user.id,
      actorName: req.user.fullName,
      actorRole: req.user.role,
      action: normalizedStatus === 'APPROVED' ? 'VERIFY_STUDENT' : 'REJECT_VERIFICATION',
      targetType: 'USER_VERIFICATION',
      targetId: verifId,
      details: `${req.user.fullName} cập nhật hồ sơ xác minh SV ${v.full_name} (${v.student_id}) thành ${normalizedStatus}${note ? `: ${note}` : ''}`,
    });

    return success(res, { id: verifId, status: normalizedStatus, note }, 'Đã xử lý hồ sơ xác minh thành công!');
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Moderator: Forbidden Keywords CRUD (Bộ lọc từ khóa cấm STU)
app.get('/api/v1/moderation/keywords', authenticateToken, requireRole('MODERATOR', 'ADMIN'), async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT id, keyword, category, severity, is_active as isActive, created_at as createdAt
      FROM stu_moderation_db.forbidden_keywords
      ORDER BY is_active DESC, id DESC
    `);
    return success(res, rows);
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

app.post('/api/v1/moderation/keywords', authenticateToken, requireRole('MODERATOR', 'ADMIN'), async (req, res) => {
  try {
    const { keyword, category = 'PROHIBITED_ITEM', severity = 'FLAG_FOR_REVIEW', isActive = true } = req.body;
    const cleanKw = String(keyword || '').trim().toLowerCase();
    if (!cleanKw || cleanKw.length < 2 || cleanKw.length > 100) {
      return failure(res, 'Từ khóa cấm phải dài từ 2 đến 100 ký tự để tránh chặn nhầm tin đăng hợp lệ', 400);
    }
    const safeSeverity = severity === 'AUTO_REJECT' ? 'AUTO_REJECT' : 'FLAG_FOR_REVIEW';

    try {
      const [result] = await pool.query(
        `INSERT INTO stu_moderation_db.forbidden_keywords (keyword, category, severity, is_active)
         VALUES (?, ?, ?, ?)`,
        [cleanKw, category || 'PROHIBITED_ITEM', safeSeverity, isActive ? 1 : 0]
      );
      await recordModerationLog({
        moderatorId: req.user.id,
        actionType: 'ADD_FORBIDDEN_KEYWORD',
        targetType: 'KEYWORD',
        targetId: result.insertId,
        reason: `Thêm từ khóa cấm "${cleanKw}" (${safeSeverity})`,
      });
      return success(res, { id: result.insertId, keyword: cleanKw, category, severity: safeSeverity, isActive: isActive ? 1 : 0 }, 'Đã thêm từ khóa cấm vào bộ lọc STU!', 201);
    } catch (dupErr) {
      if (dupErr.code === 'ER_DUP_ENTRY') {
        return failure(res, `Từ khóa "${cleanKw}" đã tồn tại trong danh sách bộ lọc`, 409);
      }
      throw dupErr;
    }
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

app.put('/api/v1/moderation/keywords/:id', authenticateToken, requireRole('MODERATOR', 'ADMIN'), async (req, res) => {
  try {
    const kwId = Number(req.params.id);
    if (!Number.isInteger(kwId) || kwId <= 0) return failure(res, 'Mã từ khóa không hợp lệ', 400);

    const { keyword, category, severity, isActive } = req.body;
    const [existing] = await pool.query('SELECT * FROM stu_moderation_db.forbidden_keywords WHERE id = ?', [kwId]);
    if (existing.length === 0) return failure(res, 'Không tìm thấy từ khóa cần cập nhật', 404);
    const cur = existing[0];

    const nextKw = keyword !== undefined ? String(keyword).trim().toLowerCase() : cur.keyword;
    if (!nextKw || nextKw.length < 2 || nextKw.length > 100) {
      return failure(res, 'Từ khóa cấm phải dài từ 2 đến 100 ký tự', 400);
    }
    const nextCat = category !== undefined ? category : cur.category;
    const nextSev = severity !== undefined ? (severity === 'AUTO_REJECT' ? 'AUTO_REJECT' : 'FLAG_FOR_REVIEW') : cur.severity;
    const nextAct = isActive !== undefined ? (isActive ? 1 : 0) : cur.is_active;

    try {
      await pool.query(
        `UPDATE stu_moderation_db.forbidden_keywords
         SET keyword = ?, category = ?, severity = ?, is_active = ?
         WHERE id = ?`,
        [nextKw, nextCat, nextSev, nextAct, kwId]
      );
    } catch (dupErr) {
      if (dupErr.code === 'ER_DUP_ENTRY') {
        return failure(res, `Từ khóa "${nextKw}" đã tồn tại trong danh sách bộ lọc`, 409);
      }
      throw dupErr;
    }

    await recordModerationLog({
      moderatorId: req.user.id,
      actionType: 'UPDATE_FORBIDDEN_KEYWORD',
      targetType: 'KEYWORD',
      targetId: kwId,
      reason: `Cập nhật từ khóa "${nextKw}" (${nextSev}, active=${nextAct})`,
    });

    return success(res, { id: kwId, keyword: nextKw, category: nextCat, severity: nextSev, isActive: nextAct }, 'Cập nhật từ khóa cấm thành công!');
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

app.delete('/api/v1/moderation/keywords/:id', authenticateToken, requireRole('MODERATOR', 'ADMIN'), async (req, res) => {
  try {
    const kwId = Number(req.params.id);
    if (!Number.isInteger(kwId) || kwId <= 0) return failure(res, 'Mã từ khóa không hợp lệ', 400);
    const [existing] = await pool.query('SELECT keyword FROM stu_moderation_db.forbidden_keywords WHERE id = ?', [kwId]);
    if (existing.length === 0) return failure(res, 'Không tìm thấy từ khóa cần xóa', 404);

    await pool.query('DELETE FROM stu_moderation_db.forbidden_keywords WHERE id = ?', [kwId]);
    await recordModerationLog({
      moderatorId: req.user.id,
      actionType: 'DELETE_FORBIDDEN_KEYWORD',
      targetType: 'KEYWORD',
      targetId: kwId,
      reason: `Xóa từ khóa cấm "${existing[0].keyword}" khỏi bộ lọc`,
    });

    return success(res, { id: kwId }, 'Đã xóa từ khóa khỏi bộ lọc STU!');
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Moderator: Audit Logs (Nhật ký kiểm duyệt nội bộ)
app.get('/api/v1/moderation/audit-logs', authenticateToken, requireRole('MODERATOR', 'ADMIN'), async (req, res) => {
  try {
    const { actionType } = req.query;
    let sql = `
      SELECT m.id, m.moderator_id as moderatorId, u.full_name as moderatorName, u.student_id as moderatorCode, u.role as moderatorRole,
             m.action_type as actionType, m.target_type as targetType, m.target_id as targetId,
             m.reason, m.created_at as createdAt
      FROM stu_moderation_db.moderation_audit_logs m
      LEFT JOIN stu_identity_db.users u ON m.moderator_id = u.id
      WHERE 1=1
    `;
    const params = [];
    if (actionType && actionType !== 'ALL') {
      sql += ' AND m.action_type = ?';
      params.push(actionType);
    }
    sql += ' ORDER BY m.id DESC LIMIT 200';
    const [rows] = await pool.query(sql, params);
    return success(res, rows);
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Moderator: Transactions Supervision (Kiểm duyệt giao dịch STU)
app.get('/api/v1/moderation/transactions', authenticateToken, requireRole('MODERATOR', 'ADMIN'), async (req, res) => {
  try {
    const { status } = req.query;
    let sql = `
      SELECT t.*, l.title as listingTitle, l.price as listingOriginalPrice, l.status as listingStatus,
             (SELECT image_url FROM stu_listing_db.listing_images WHERE listing_id = l.id LIMIT 1) as listingImage,
             u1.full_name as buyerName, u1.student_id as buyerStudentCode, u1.email as buyerEmail,
             u2.full_name as sellerName, u2.student_id as sellerStudentCode, u2.email as sellerEmail
      FROM stu_transaction_db.transactions t
      LEFT JOIN stu_listing_db.listings l ON t.listing_id = l.id
      LEFT JOIN stu_identity_db.users u1 ON t.buyer_id = u1.id
      LEFT JOIN stu_identity_db.users u2 ON t.seller_id = u2.id
      WHERE 1=1
    `;
    const params = [];
    if (status && status !== 'ALL') {
      sql += ' AND t.status = ?';
      params.push(status);
    }
    sql += ` ORDER BY
      CASE WHEN t.status = 'DISPUTED' THEN 0
           WHEN t.status = 'REQUESTED' THEN 1
           WHEN t.status = 'ACCEPTED' THEN 2
           ELSE 3 END ASC, t.id DESC`;
    const [rows] = await pool.query(sql, params);
    return success(res, rows);
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

app.patch('/api/v1/moderation/transactions/:id', authenticateToken, requireRole('MODERATOR', 'ADMIN'), async (req, res) => {
  try {
    const txId = req.params.id;
    const { status, reason } = req.body;
    const allowedModStatuses = ['ACCEPTED', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'DISPUTED'];
    if (!allowedModStatuses.includes(status)) {
      return failure(res, 'Trạng thái kiểm duyệt giao dịch không hợp lệ', 400);
    }

    const [txRows] = await pool.query(
      `SELECT t.*, l.title as listingTitle
       FROM stu_transaction_db.transactions t
       LEFT JOIN stu_listing_db.listings l ON t.listing_id = l.id
       WHERE t.id = ?`,
      [txId]
    );
    if (txRows.length === 0) return failure(res, 'Không tìm thấy giao dịch', 404);
    const tx = txRows[0];

    const finalReason = reason || `Kiểm duyệt viên ${req.user.fullName} chuyển trạng thái sang ${status}`;
    if (status === 'CANCELLED') {
      await pool.query(
        'UPDATE stu_transaction_db.transactions SET status = ?, cancel_reason = ? WHERE id = ?',
        [status, finalReason, txId]
      );
      await pool.query("UPDATE stu_listing_db.listings SET status = 'ACTIVE' WHERE id = ?", [tx.listing_id]);
    } else {
      await pool.query('UPDATE stu_transaction_db.transactions SET status = ? WHERE id = ?', [status, txId]);
      if (status === 'COMPLETED') {
        await pool.query("UPDATE stu_listing_db.listings SET status = 'SOLD' WHERE id = ?", [tx.listing_id]);
      }
    }

    await pool.query(
      `INSERT INTO stu_transaction_db.transaction_timeline (transaction_id, status, note, actor_id)
       VALUES (?, ?, ?, ?)`,
      [txId, status, `[Kiểm duyệt STU] ${finalReason}`, req.user.id]
    );

    // Notify both buyer & seller
    for (const uid of [tx.buyer_id, tx.seller_id]) {
      try {
        await pool.query(
          `INSERT INTO stu_interaction_db.notifications (user_id, title, content, type, link_url)
           VALUES (?, ?, ?, 'TRANSACTION', '/transactions')`,
          [
            uid,
            `Ban Kiểm Duyệt STU cập nhật giao dịch ${tx.transaction_code}`,
            `Giao dịch cho "${tx.listingTitle || '#' + tx.listing_id}" được cập nhật trạng thái ${status}. Lý do: ${finalReason}`,
          ]
        );
      } catch (e) {}
    }

    await recordModerationLog({
      moderatorId: req.user.id,
      actionType: `MODERATE_TRANSACTION_${status}`,
      targetType: 'TRANSACTION',
      targetId: txId,
      reason: finalReason,
    });
    await recordAuditLog({
      actorId: req.user.id,
      actorName: req.user.fullName,
      actorRole: req.user.role,
      action: `MODERATE_TRANSACTION_${status}`,
      targetType: 'TRANSACTION',
      targetId: txId,
      details: `${req.user.fullName} kiểm duyệt giao dịch ${tx.transaction_code} -> ${status}: ${finalReason}`,
    });

    return success(res, { id: txId, status }, 'Đã cập nhật kết quả kiểm duyệt giao dịch!');
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Get moderation & admin listings
app.get(['/api/v1/moderation/listings', '/api/v1/admin/listings'], authenticateToken, requireRole('MODERATOR', 'ADMIN'), async (req, res) => {
  try {
    const { status, abnormalOnly } = req.query;
    let sql = `
      SELECT l.*, c.name as categoryName, u.full_name as sellerName, u.student_id as sellerStudentCode,
             (CASE WHEN l.price >= 10000000 THEN 1 ELSE 0 END) as isAbnormalPrice,
             (SELECT image_url FROM stu_listing_db.listing_images WHERE listing_id = l.id LIMIT 1) as primaryImageUrl
      FROM stu_listing_db.listings l
      LEFT JOIN stu_listing_db.categories c ON l.category_id = c.id
      LEFT JOIN stu_identity_db.users u ON l.seller_id = u.id
      WHERE 1=1
    `;
    const params = [];
    if (status && status !== 'ALL') {
      sql += ' AND l.status = ?';
      params.push(status);
    }
    if (abnormalOnly === 'true' || abnormalOnly === '1') {
      sql += ' AND l.price >= 10000000';
    }
    // Prioritize PENDING_APPROVAL and high price items on top
    sql += ` ORDER BY 
      CASE WHEN l.status = 'PENDING_APPROVAL' THEN 0 
           WHEN l.status = 'DRAFT' THEN 1 
           WHEN l.status = 'ACTIVE' THEN 2 
           ELSE 3 END ASC,
      CASE WHEN l.price >= 10000000 THEN 0 ELSE 1 END ASC,
      l.id DESC`;

    const [rows] = await pool.query(sql, params);
    return success(res, rows);
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Update listing moderation status (Approve / Reject / Hide) with enum & rejection-reason guards
app.patch(['/api/v1/moderation/listings/:id', '/api/v1/admin/listings/:id'], authenticateToken, requireRole('MODERATOR', 'ADMIN'), async (req, res) => {
  try {
    const { status, reason } = req.body;
    const listingId = Number(req.params.id);
    if (!Number.isInteger(listingId) || listingId <= 0) {
      return failure(res, 'Mã tin đăng không hợp lệ', 400);
    }

    const allowedModStatuses = ['ACTIVE', 'REJECTED', 'HIDDEN', 'PENDING_APPROVAL'];
    if (!status || !allowedModStatuses.includes(status)) {
      return failure(res, 'Trạng thái kiểm duyệt tin đăng không hợp lệ', 400);
    }

    const cleanReason = String(reason || '').trim();
    if (status === 'REJECTED' && cleanReason.length < 5) {
      return failure(res, 'Vui lòng nhập lý do từ chối tin đăng (tối thiểu 5 ký tự) để gửi phản hồi cho sinh viên', 400);
    }

    const [listingRows] = await pool.query('SELECT seller_id, title, price, status FROM stu_listing_db.listings WHERE id = ?', [listingId]);
    if (listingRows.length === 0) {
      return failure(res, 'Không tìm thấy tin đăng', 404);
    }
    const listing = listingRows[0];

    await pool.query('UPDATE stu_listing_db.listings SET status = ?, updated_at = NOW() WHERE id = ?', [status, listingId]);

    // Record audit log & moderation audit log
    const actionName = status === 'ACTIVE' ? 'APPROVE_LISTING' : (status === 'REJECTED' ? 'REJECT_LISTING' : 'UPDATE_LISTING_STATUS');
    const actionDesc = status === 'ACTIVE'
      ? `Phê duyệt hiển thị tin đăng #${listingId}: "${listing.title}" (${Number(listing.price).toLocaleString('vi-VN')} đ)`
      : status === 'REJECTED'
      ? `Từ chối tin đăng #${listingId}: "${listing.title}" - Lý do: ${cleanReason}`
      : `Chuyển trạng thái tin đăng #${listingId} thành ${status}${cleanReason ? ` - Lý do: ${cleanReason}` : ''}`;

    await recordModerationLog({
      moderatorId: req.user.id,
      actionType: actionName,
      targetType: 'LISTING',
      targetId: listingId,
      reason: actionDesc,
    });

    await recordAuditLog({
      actorId: req.user.id,
      actorName: req.user.fullName,
      actorRole: req.user.role,
      action: actionName,
      targetType: 'LISTING',
      targetId: listingId,
      details: `${req.user.fullName} (${req.user.role}): ${actionDesc}`
    });

    // Send real-time notification to the seller
    try {
      const notifTitle = status === 'ACTIVE' 
        ? 'Tin đăng của bạn đã được duyệt!' 
        : status === 'REJECTED' 
        ? 'Tin đăng bị từ chối kiểm duyệt' 
        : 'Trạng thái tin đăng đã cập nhật';
      const notifBody = status === 'ACTIVE'
        ? `Tin đăng "${listing.title}" đã được Ban Kiểm Duyệt STU duyệt và đang hiển thị công khai trên sàn.`
        : status === 'REJECTED'
        ? `Tin đăng "${listing.title}" đã bị từ chối kiểm duyệt. Lý do: ${cleanReason}`
        : `Tin đăng "${listing.title}" vừa được cập nhật sang trạng thái ${status}.${cleanReason ? ` Lý do: ${cleanReason}` : ''}`;

      await pool.query(
        'INSERT INTO stu_interaction_db.notifications (user_id, title, content, type, link_url) VALUES (?, ?, ?, ?, ?)',
        [listing.seller_id, notifTitle, notifBody, status === 'REJECTED' ? 'WARNING' : 'SYSTEM', '/my-listings']
      );
    } catch (notifErr) {
      console.warn('Seller notification warning:', notifErr.message);
    }

    return success(res, { id: listingId, status }, 'Cập nhật trạng thái kiểm duyệt tin thành công!');
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Reviews API: Get user reviews
app.get('/api/v1/users/:id/reviews', async (req, res) => {
  try {
    const [reviews] = await pool.query(`
      SELECT r.id, r.reviewer_id as reviewerId, r.reviewee_id as revieweeId,
             r.transaction_id as transactionId, r.rating, r.comment, r.created_at as createdAt,
             u.full_name as reviewerName, u.student_id as reviewerStudentCode
      FROM stu_interaction_db.reviews r
      JOIN stu_identity_db.users u ON u.id = r.reviewer_id
      WHERE r.reviewee_id = ?
      ORDER BY r.id DESC
    `, [req.params.id]);
    return success(res, reviews);
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Helper to record system and admin audit logs
async function recordAuditLog({ actorId, actorName, actorRole, action, targetType, targetId, details, ip = '127.0.0.1' }) {
  try {
    await pool.query(
      `INSERT INTO stu_identity_db.audit_logs (actor_id, actor_name, actor_role, action, target_type, target_id, details, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [actorId, actorName, actorRole, action, targetType, targetId ? String(targetId) : null, details || '', ip]
    );
  } catch (err) {
    console.warn('recordAuditLog warning:', err.message);
  }
}

// ==========================================
// 9. ADMIN ENDPOINTS (RBAC PROTECTED)
// ==========================================

// Get all users
app.get('/api/v1/admin/users', authenticateToken, requireRole('ADMIN'), async (req, res) => {
  try {
    const [users] = await pool.query(`
      SELECT u.id, u.student_id as studentId, u.email, u.full_name as fullName,
             u.phone_number as phone, u.role, u.status, u.created_at as createdAt,
             (SELECT status FROM stu_identity_db.user_verifications WHERE user_id = u.id ORDER BY id DESC LIMIT 1) as verificationStatus
      FROM stu_identity_db.users u
      ORDER BY u.id ASC
    `);
    return success(res, users);
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Update user status or role (Lock/Unlock account, promote) with self-lockout & last-admin guards
app.patch('/api/v1/admin/users/:id/status', authenticateToken, requireRole('ADMIN'), async (req, res) => {
  try {
    const { status, role } = req.body;
    const targetUserId = Number(req.params.id);
    if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
      return failure(res, 'Mã tài khoản người dùng không hợp lệ', 400);
    }
    if (!status && !role) {
      return failure(res, 'Vui lòng cung cấp trạng thái hoặc vai trò cần cập nhật', 400);
    }

    const allowedStatuses = ['ACTIVE', 'LOCKED', 'BANNED', 'SUSPENDED'];
    const allowedRoles = ['STUDENT', 'MODERATOR', 'ADMIN'];
    if (status && !allowedStatuses.includes(status)) {
      return failure(res, 'Trạng thái tài khoản không hợp lệ (ACTIVE, LOCKED, BANNED, SUSPENDED)', 400);
    }
    if (role && !allowedRoles.includes(role)) {
      return failure(res, 'Vai trò phân quyền không hợp lệ (STUDENT, MODERATOR, ADMIN)', 400);
    }

    const [targetRows] = await pool.query(
      'SELECT id, full_name as fullName, email, role, status FROM stu_identity_db.users WHERE id = ?',
      [targetUserId]
    );
    if (targetRows.length === 0) {
      return failure(res, 'Không tìm thấy tài khoản người dùng trên hệ thống STU', 404);
    }
    const targetUser = targetRows[0];

    // Guard 1: Prevent Admin self-lockout and self-demotion
    if (targetUser.id === req.user.id) {
      if (status && status !== 'ACTIVE') {
        return failure(res, 'Bạn không thể tự khóa tài khoản Quản trị viên của chính mình!', 403);
      }
      if (role && role !== 'ADMIN') {
        return failure(res, 'Bạn không thể tự hạ vai trò Quản trị viên của chính mình!', 403);
      }
    }

    // Guard 2: Always retain at least 1 active ADMIN in the system
    const losingAdminPower =
      targetUser.role === 'ADMIN' &&
      ((status && status !== 'ACTIVE') || (role && role !== 'ADMIN'));
    if (losingAdminPower) {
      const [otherAdmins] = await pool.query(
        "SELECT COUNT(*) as cnt FROM stu_identity_db.users WHERE role = 'ADMIN' AND status = 'ACTIVE' AND id != ?",
        [targetUserId]
      );
      if (Number(otherAdmins[0]?.cnt || 0) === 0) {
        return failure(res, 'Hệ thống bắt buộc phải duy trì tối thiểu 01 Quản trị viên (ADMIN) đang hoạt động!', 400);
      }
    }

    if (status) {
      await pool.query('UPDATE stu_identity_db.users SET status = ? WHERE id = ?', [status, targetUserId]);

      if (status === 'LOCKED' || status === 'BANNED' || status === 'SUSPENDED') {
        // Automatically hide all active listings of the locked user
        await pool.query('UPDATE stu_listing_db.listings SET status = "HIDDEN" WHERE seller_id = ? AND status = "ACTIVE"', [targetUserId]);

        // Send high-priority alert notification
        try {
          await pool.query(
            `INSERT INTO stu_interaction_db.notifications (user_id, title, content, type, link_url)
             VALUES (?, 'Tài khoản của bạn đã bị KHÓA', 'Quản trị viên đã khóa tài khoản của bạn do vi phạm quy chế STU. Toàn bộ tin đăng đã bị ẩn và quyền giao dịch bị đình chỉ.', 'SYSTEM', '/profile')`,
            [targetUserId]
          );
        } catch (e) {}

        await recordAuditLog({
          actorId: req.user.id,
          actorName: req.user.fullName,
          actorRole: req.user.role,
          action: 'LOCK_USER',
          targetType: 'USER',
          targetId: targetUserId,
          details: `Khóa tài khoản người dùng #${targetUserId} (${targetUser.fullName}) và tự động ẩn toàn bộ tin đăng đang hoạt động.`
        });
      } else if (status === 'ACTIVE') {
        // Restore listings when unlocked
        await pool.query('UPDATE stu_listing_db.listings SET status = "ACTIVE" WHERE seller_id = ? AND status = "HIDDEN"', [targetUserId]);

        try {
          await pool.query(
            `INSERT INTO stu_interaction_db.notifications (user_id, title, content, type, link_url)
             VALUES (?, 'Tài khoản đã được MỞ KHÓA', 'Quản trị viên đã kích hoạt lại tài khoản của bạn. Bạn có thể tiếp tục sử dụng đầy đủ chức năng của Sàn.', 'SYSTEM', '/')`,
            [targetUserId]
          );
        } catch (e) {}

        await recordAuditLog({
          actorId: req.user.id,
          actorName: req.user.fullName,
          actorRole: req.user.role,
          action: 'UNLOCK_USER',
          targetType: 'USER',
          targetId: targetUserId,
          details: `Mở khóa tài khoản người dùng #${targetUserId} (${targetUser.fullName}) và khôi phục các tin đăng đã ẩn.`
        });
      }
    }

    if (role) {
      await pool.query('UPDATE stu_identity_db.users SET role = ? WHERE id = ?', [role, targetUserId]);
      await recordAuditLog({
        actorId: req.user.id,
        actorName: req.user.fullName,
        actorRole: req.user.role,
        action: 'CHANGE_ROLE',
        targetType: 'USER',
        targetId: targetUserId,
        details: `Cập nhật vai trò người dùng #${targetUserId} (${targetUser.fullName}) từ ${targetUser.role} thành ${role}`
      });
    }

    const message = status === 'LOCKED'
      ? 'Đã khóa tài khoản thành công! Toàn bộ tin đăng của người dùng đã bị ẩn và quyền truy cập bị đình chỉ.'
      : 'Cập nhật tài khoản người dùng thành công!';

    return success(res, { id: targetUserId, status: status || targetUser.status, role: role || targetUser.role }, message);
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// ==========================================
// ADMIN CATEGORIES MANAGEMENT
// ==========================================

// Get all categories with listing counts
app.get('/api/v1/admin/categories', authenticateToken, requireRole('ADMIN'), async (req, res) => {
  try {
    const [categories] = await pool.query(`
      SELECT c.id, c.parent_id as parentId, c.name, c.slug, c.icon_url as iconUrl,
             c.sort_order as sortOrder, c.is_active as isActive, c.created_at as createdAt,
             COUNT(l.id) as listingCount
      FROM stu_listing_db.categories c
      LEFT JOIN stu_listing_db.listings l ON l.category_id = c.id
      GROUP BY c.id, c.parent_id, c.name, c.slug, c.icon_url, c.sort_order, c.is_active, c.created_at
      ORDER BY c.sort_order ASC, c.id ASC
    `);
    return success(res, categories);
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Get all listings belonging to a specific category (for Admin direct preview)
app.get('/api/v1/admin/categories/:id/listings', authenticateToken, requireRole('ADMIN'), async (req, res) => {
  try {
    const catId = Number(req.params.id);
    if (!Number.isInteger(catId) || catId <= 0) {
      return failure(res, 'ID danh mục không hợp lệ.', 400);
    }

    const [catRows] = await pool.query(
      'SELECT id, name, slug, sort_order as sortOrder, is_active as isActive FROM stu_listing_db.categories WHERE id = ?',
      [catId]
    );
    if (catRows.length === 0) {
      return failure(res, 'Không tìm thấy danh mục hàng hóa.', 404);
    }

    const [listings] = await pool.query(
      `SELECT l.id, l.seller_id as sellerId, l.category_id as categoryId, l.title, l.price,
              l.item_condition as itemCondition, l.status, l.created_at as createdAt,
              u.full_name as sellerName, u.student_id as sellerStudentCode, u.email as sellerEmail,
              (SELECT image_url FROM stu_listing_db.listing_images WHERE listing_id = l.id ORDER BY display_order ASC LIMIT 1) as primaryImageUrl
       FROM stu_listing_db.listings l
       LEFT JOIN stu_identity_db.users u ON l.seller_id = u.id
       WHERE l.category_id = ?
       ORDER BY l.created_at DESC, l.id DESC`,
      [catId]
    );

    return success(res, {
      category: catRows[0],
      listings,
      total: listings.length,
    });
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Create category (with duplicate slug & validation guards)
app.post('/api/v1/admin/categories', authenticateToken, requireRole('ADMIN'), async (req, res) => {
  try {
    const { name, slug, sortOrder, isActive, iconUrl } = req.body;
    const cleanName = String(name || '').trim();
    if (!cleanName || cleanName.length < 2 || cleanName.length > 100) {
      return failure(res, 'Tên danh mục phải dài từ 2 đến 100 ký tự', 400);
    }
    const finalSlug = (slug && String(slug).trim()) || cleanName.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    if (!finalSlug || !/^[a-z0-9-]+$/.test(finalSlug)) {
      return failure(res, 'Đường dẫn slug chỉ được chứa chữ thường không dấu, số và dấu gạch ngang (-)', 400);
    }
    const finalSort = sortOrder !== undefined && sortOrder !== '' ? Number(sortOrder) : 10;
    if (!Number.isInteger(finalSort) || finalSort < 0 || finalSort > 9999) {
      return failure(res, 'Thứ tự hiển thị phải là số nguyên không âm (0 - 9999)', 400);
    }
    const finalActive = isActive !== undefined ? (isActive ? 1 : 0) : 1;

    try {
      const [result] = await pool.query(
        `INSERT INTO stu_listing_db.categories (name, slug, sort_order, is_active, icon_url)
         VALUES (?, ?, ?, ?, ?)`,
        [cleanName, finalSlug, finalSort, finalActive, iconUrl || null]
      );

      await recordAuditLog({
        actorId: req.user.id,
        actorName: req.user.fullName,
        actorRole: req.user.role,
        action: 'ADD_CATEGORY',
        targetType: 'CATEGORY',
        targetId: result.insertId,
        details: `Thêm danh mục hàng hóa mới: "${cleanName}" (slug: ${finalSlug})`
      });

      return success(res, { id: result.insertId, name: cleanName, slug: finalSlug, sortOrder: finalSort, isActive: finalActive }, 'Thêm danh mục mới thành công!', 201);
    } catch (dupErr) {
      if (dupErr.code === 'ER_DUP_ENTRY') {
        return failure(res, `Đường dẫn slug "${finalSlug}" đã tồn tại trên hệ thống, vui lòng chọn tên hoặc slug khác`, 409);
      }
      throw dupErr;
    }
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Update category (with existence, validation & duplicate slug guards)
app.put('/api/v1/admin/categories/:id', authenticateToken, requireRole('ADMIN'), async (req, res) => {
  try {
    const catId = Number(req.params.id);
    if (!Number.isInteger(catId) || catId <= 0) return failure(res, 'Mã danh mục không hợp lệ', 400);

    const [existing] = await pool.query('SELECT id, name FROM stu_listing_db.categories WHERE id = ?', [catId]);
    if (existing.length === 0) return failure(res, 'Không tìm thấy danh mục cần cập nhật', 404);

    const { name, slug, sortOrder, isActive, iconUrl } = req.body;
    const cleanName = String(name || '').trim();
    if (!cleanName || cleanName.length < 2 || cleanName.length > 100) {
      return failure(res, 'Tên danh mục phải dài từ 2 đến 100 ký tự', 400);
    }
    const finalSlug = (slug && String(slug).trim()) || cleanName.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    if (!finalSlug || !/^[a-z0-9-]+$/.test(finalSlug)) {
      return failure(res, 'Đường dẫn slug chỉ được chứa chữ thường không dấu, số và dấu gạch ngang (-)', 400);
    }
    const finalSort = sortOrder !== undefined && sortOrder !== '' ? Number(sortOrder) : 0;
    if (!Number.isInteger(finalSort) || finalSort < 0 || finalSort > 9999) {
      return failure(res, 'Thứ tự hiển thị phải là số nguyên không âm (0 - 9999)', 400);
    }

    try {
      await pool.query(
        `UPDATE stu_listing_db.categories
         SET name = ?, slug = ?, sort_order = ?, is_active = ?, icon_url = ?
         WHERE id = ?`,
        [cleanName, finalSlug, finalSort, isActive ? 1 : 0, iconUrl || null, catId]
      );
    } catch (dupErr) {
      if (dupErr.code === 'ER_DUP_ENTRY') {
        return failure(res, `Đường dẫn slug "${finalSlug}" đã được dùng bởi danh mục khác`, 409);
      }
      throw dupErr;
    }

    await recordAuditLog({
      actorId: req.user.id,
      actorName: req.user.fullName,
      actorRole: req.user.role,
      action: 'UPDATE_CATEGORY',
      targetType: 'CATEGORY',
      targetId: catId,
      details: `Cập nhật thông tin danh mục #${catId} thành "${cleanName}" (slug: ${finalSlug})`
    });

    return success(res, { id: catId, name: cleanName, slug: finalSlug, sortOrder: finalSort, isActive: isActive ? 1 : 0 }, 'Cập nhật danh mục thành công!');
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Toggle category active status
app.patch('/api/v1/admin/categories/:id/status', authenticateToken, requireRole('ADMIN'), async (req, res) => {
  try {
    const catId = Number(req.params.id);
    if (!Number.isInteger(catId) || catId <= 0) return failure(res, 'Mã danh mục không hợp lệ', 400);
    const { isActive } = req.body;
    if (isActive === undefined) return failure(res, 'Thiếu trạng thái kích hoạt (isActive)', 400);

    const [existing] = await pool.query('SELECT id, name FROM stu_listing_db.categories WHERE id = ?', [catId]);
    if (existing.length === 0) return failure(res, 'Không tìm thấy danh mục', 404);

    await pool.query('UPDATE stu_listing_db.categories SET is_active = ? WHERE id = ?', [isActive ? 1 : 0, catId]);

    await recordAuditLog({
      actorId: req.user.id,
      actorName: req.user.fullName,
      actorRole: req.user.role,
      action: 'TOGGLE_CATEGORY_STATUS',
      targetType: 'CATEGORY',
      targetId: catId,
      details: `${isActive ? 'Hiển thị' : 'Ẩn'} danh mục #${catId} ("${existing[0].name}")`
    });

    return success(res, { id: catId, isActive: isActive ? 1 : 0 }, 'Cập nhật trạng thái danh mục thành công!');
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Category hard-delete is disabled: categories can only be edited or hidden via PATCH /status
app.delete('/api/v1/admin/categories/:id', authenticateToken, requireRole('ADMIN'), async (req, res) => {
  return failure(
    res,
    'Chức năng xóa danh mục hàng hóa đã bị vô hiệu hóa. Vui lòng sử dụng chức năng ẩn/hiển thị danh mục để bảo toàn dữ liệu.',
    405
  );
});

// ==========================================
// ADMIN BILLING & INVOICE MANAGEMENT
// ==========================================

// Get all packages with revenue and usage stats
app.get('/api/v1/admin/billing/packages', authenticateToken, requireRole('ADMIN'), async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT p.id, p.package_code as packageCode, p.name, p.description,
             p.price, p.duration_days as durationDays, p.is_active as isActive, p.created_at as createdAt,
             (SELECT COUNT(*) FROM stu_billing_db.invoices i WHERE i.package_id = p.id AND i.status = 'PAID') as totalPurchases,
             (SELECT COALESCE(SUM(i.amount), 0) FROM stu_billing_db.invoices i WHERE i.package_id = p.id AND i.status = 'PAID') as totalRevenue
      FROM stu_billing_db.fee_packages p
      ORDER BY p.price ASC
    `);
    return success(res, rows);
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Create billing package (with code format, duplicate & numeric range guards)
app.post('/api/v1/admin/billing/packages', authenticateToken, requireRole('ADMIN'), async (req, res) => {
  try {
    const { packageCode, name, description, price, durationDays, isActive = true } = req.body;
    const cleanCode = String(packageCode || '').trim().toUpperCase();
    const cleanName = String(name || '').trim();
    const numPrice = Number(price);
    const numDays = Number(durationDays);

    if (!cleanCode || !/^[A-Z0-9_-]{3,40}$/.test(cleanCode)) {
      return failure(res, 'Mã gói phí phải dài 3–40 ký tự, chỉ gồm chữ in hoa, số, gạch dưới (_) hoặc gạch ngang (-)', 400);
    }
    if (!cleanName || cleanName.length < 2 || cleanName.length > 100) {
      return failure(res, 'Tên gói phí phải dài từ 2 đến 100 ký tự', 400);
    }
    if (!Number.isFinite(numPrice) || numPrice < 0 || numPrice > 50000000) {
      return failure(res, 'Giá niêm yết phải là số không âm và không vượt quá 50.000.000 VNĐ', 400);
    }
    if (!Number.isInteger(numDays) || numDays < 1 || numDays > 365) {
      return failure(res, 'Thời hạn hiệu lực của gói phải từ 1 đến 365 ngày', 400);
    }

    try {
      const [result] = await pool.query(
        `INSERT INTO stu_billing_db.fee_packages (package_code, name, description, price, duration_days, is_active)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [cleanCode, cleanName, String(description || '').trim(), numPrice, numDays, isActive ? 1 : 0]
      );

      await recordAuditLog({
        actorId: req.user.id,
        actorName: req.user.fullName,
        actorRole: req.user.role,
        action: 'ADD_BILLING_PACKAGE',
        targetType: 'BILLING',
        targetId: result.insertId,
        details: `Tạo gói phí niêm yết mới: "${cleanName}" (${cleanCode}) - ${numPrice.toLocaleString('vi-VN')} VNĐ / ${numDays} ngày`
      });

      return success(res, { id: result.insertId, packageCode: cleanCode, name: cleanName, price: numPrice, durationDays: numDays }, 'Thêm gói phí niêm yết thành công!', 201);
    } catch (dupErr) {
      if (dupErr.code === 'ER_DUP_ENTRY') {
        return failure(res, `Mã gói phí "${cleanCode}" đã tồn tại trên hệ thống, vui lòng chọn mã khác`, 409);
      }
      throw dupErr;
    }
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Update billing package (with existence & numeric range guards)
app.put('/api/v1/admin/billing/packages/:id', authenticateToken, requireRole('ADMIN'), async (req, res) => {
  try {
    const pkgId = Number(req.params.id);
    if (!Number.isInteger(pkgId) || pkgId <= 0) return failure(res, 'Mã gói phí không hợp lệ', 400);

    const [existing] = await pool.query('SELECT id, package_code FROM stu_billing_db.fee_packages WHERE id = ?', [pkgId]);
    if (existing.length === 0) return failure(res, 'Không tìm thấy gói phí cần cập nhật', 404);

    const { name, description, price, durationDays, isActive } = req.body;
    const cleanName = String(name || '').trim();
    const numPrice = Number(price);
    const numDays = Number(durationDays);

    if (!cleanName || cleanName.length < 2 || cleanName.length > 100) {
      return failure(res, 'Tên gói phí phải dài từ 2 đến 100 ký tự', 400);
    }
    if (!Number.isFinite(numPrice) || numPrice < 0 || numPrice > 50000000) {
      return failure(res, 'Giá niêm yết phải là số không âm và không vượt quá 50.000.000 VNĐ', 400);
    }
    if (!Number.isInteger(numDays) || numDays < 1 || numDays > 365) {
      return failure(res, 'Thời hạn hiệu lực của gói phải từ 1 đến 365 ngày', 400);
    }

    await pool.query(
      `UPDATE stu_billing_db.fee_packages
       SET name = ?, description = ?, price = ?, duration_days = ?, is_active = ?
       WHERE id = ?`,
      [cleanName, String(description || '').trim(), numPrice, numDays, isActive ? 1 : 0, pkgId]
    );

    await recordAuditLog({
      actorId: req.user.id,
      actorName: req.user.fullName,
      actorRole: req.user.role,
      action: 'UPDATE_BILLING_PACKAGE',
      targetType: 'BILLING',
      targetId: pkgId,
      details: `Cập nhật cấu hình gói phí #${pkgId} ("${cleanName}") - ${numPrice.toLocaleString('vi-VN')} VNĐ / ${numDays} ngày`
    });

    return success(res, { id: pkgId, name: cleanName, price: numPrice, durationDays: numDays, isActive: isActive ? 1 : 0 }, 'Cập nhật gói phí thành công!');
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Delete billing package (safe disable if referenced by invoices)
app.delete('/api/v1/admin/billing/packages/:id', authenticateToken, requireRole('ADMIN'), async (req, res) => {
  try {
    const pkgId = Number(req.params.id);
    if (!Number.isInteger(pkgId) || pkgId <= 0) return failure(res, 'Mã gói phí không hợp lệ', 400);

    const [existing] = await pool.query('SELECT id, name, package_code FROM stu_billing_db.fee_packages WHERE id = ?', [pkgId]);
    if (existing.length === 0) return failure(res, 'Không tìm thấy gói phí cần xóa', 404);

    const [invCount] = await pool.query('SELECT COUNT(*) as cnt FROM stu_billing_db.invoices WHERE package_id = ?', [pkgId]);
    if (Number(invCount[0]?.cnt || 0) > 0) {
      await pool.query('UPDATE stu_billing_db.fee_packages SET is_active = 0 WHERE id = ?', [pkgId]);
      await recordAuditLog({
        actorId: req.user.id,
        actorName: req.user.fullName,
        actorRole: req.user.role,
        action: 'UPDATE_BILLING_PACKAGE',
        targetType: 'BILLING',
        targetId: pkgId,
        details: `Tạm dừng gói phí #${pkgId} ("${existing[0].name}") thay vì xóa cứng vì đã có ${invCount[0].cnt} hóa đơn thanh toán tham chiếu.`
      });
      return success(res, { id: pkgId, isActive: 0, softDisabled: true }, `Gói phí đã có ${invCount[0].cnt} hóa đơn phát sinh. Hệ thống đã chuyển sang trạng thái Tạm dừng để bảo toàn sổ kế toán.`);
    }

    await pool.query('DELETE FROM stu_billing_db.fee_packages WHERE id = ?', [pkgId]);
    await recordAuditLog({
      actorId: req.user.id,
      actorName: req.user.fullName,
      actorRole: req.user.role,
      action: 'DELETE_BILLING_PACKAGE',
      targetType: 'BILLING',
      targetId: pkgId,
      details: `Xóa gói phí #${pkgId} ("${existing[0].name}" - ${existing[0].package_code})`
    });

    return success(res, { id: pkgId }, 'Đã xóa gói phí thành công!');
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Get invoices history
app.get('/api/v1/admin/billing/invoices', authenticateToken, requireRole('ADMIN'), async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT i.id, i.invoice_code as invoiceCode, i.user_id as userId,
             u.full_name as userName, u.student_id as studentCode,
             i.listing_id as listingId, l.title as listingTitle,
             i.package_id as packageId, p.name as packageName, p.package_code as packageCode,
             i.amount, i.status, i.created_at as createdAt, i.paid_at as paidAt
      FROM stu_billing_db.invoices i
      LEFT JOIN stu_identity_db.users u ON u.id = i.user_id
      LEFT JOIN stu_listing_db.listings l ON l.id = i.listing_id
      LEFT JOIN stu_billing_db.fee_packages p ON p.id = i.package_id
      ORDER BY i.created_at DESC
    `);
    return success(res, rows);
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// ==========================================
// ADMIN DETAILED ANALYTICS & REPORTS
// ==========================================

app.get('/api/v1/admin/analytics/details', authenticateToken, requireRole('ADMIN'), async (req, res) => {
  try {
    // 1. Overall KPIs
    const [users] = await pool.query(`
      SELECT 
        COUNT(*) as totalUsers,
        SUM(CASE WHEN role = 'STUDENT' THEN 1 ELSE 0 END) as studentCount,
        SUM(CASE WHEN role = 'MODERATOR' THEN 1 ELSE 0 END) as modCount,
        SUM(CASE WHEN role = 'ADMIN' THEN 1 ELSE 0 END) as adminCount,
        SUM(CASE WHEN status = 'LOCKED' OR status = 'BANNED' THEN 1 ELSE 0 END) as lockedCount
      FROM stu_identity_db.users
    `);

    const [verifs] = await pool.query(`
      SELECT 
        SUM(CASE WHEN status IN ('VERIFIED', 'APPROVED') THEN 1 ELSE 0 END) as verifiedCount,
        SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) as pendingCount,
        SUM(CASE WHEN status = 'REJECTED' THEN 1 ELSE 0 END) as rejectedCount
      FROM stu_identity_db.user_verifications
    `);

    const [listings] = await pool.query(`
      SELECT 
        COUNT(*) as totalListings,
        SUM(CASE WHEN status = 'ACTIVE' THEN 1 ELSE 0 END) as activeListings,
        SUM(CASE WHEN status = 'PENDING_APPROVAL' THEN 1 ELSE 0 END) as pendingListings,
        SUM(CASE WHEN status = 'SOLD' THEN 1 ELSE 0 END) as soldListings,
        SUM(CASE WHEN status = 'HIDDEN' THEN 1 ELSE 0 END) as hiddenListings,
        SUM(CASE WHEN is_boosted = 1 THEN 1 ELSE 0 END) as boostedListings
      FROM stu_listing_db.listings
    `);

    const [transactions] = await pool.query(`
      SELECT 
        COUNT(*) as totalTransactions,
        SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) as completedTransactions,
        SUM(CASE WHEN status IN ('REQUESTED', 'ACCEPTED', 'CONFIRMED') THEN 1 ELSE 0 END) as pendingTransactions,
        SUM(CASE WHEN status = 'DISPUTED' THEN 1 ELSE 0 END) as disputedTransactions,
        SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END) as cancelledTransactions
      FROM stu_transaction_db.transactions
    `);

    const [billing] = await pool.query(`
      SELECT 
        COALESCE(SUM(CASE WHEN status = 'PAID' THEN amount ELSE 0 END), 0) as totalRevenue,
        COUNT(*) as totalInvoices,
        SUM(CASE WHEN status = 'PAID' THEN 1 ELSE 0 END) as paidInvoices
      FROM stu_billing_db.invoices
    `);

    // 2. Category distribution
    const [categories] = await pool.query(`
      SELECT c.id, c.name, COUNT(l.id) as listingCount
      FROM stu_listing_db.categories c
      LEFT JOIN stu_listing_db.listings l ON l.category_id = c.id
      GROUP BY c.id, c.name
      ORDER BY listingCount DESC
    `);

    // 3. Campus meetup locations distribution
    const [locations] = await pool.query(`
      SELECT COALESCE(location_notes, 'Khuôn viên trường STU (180 Cao Lỗ)') as location, COUNT(*) as count
      FROM stu_listing_db.listings
      WHERE location_notes IS NOT NULL AND location_notes != ''
      GROUP BY location_notes
      ORDER BY count DESC
      LIMIT 6
    `);

    // 4. Top active sellers
    const [topSellers] = await pool.query(`
      SELECT u.id, u.full_name as fullName, u.student_id as studentCode, COUNT(l.id) as listingCount
      FROM stu_identity_db.users u
      JOIN stu_listing_db.listings l ON l.seller_id = u.id
      GROUP BY u.id, u.full_name, u.student_id
      ORDER BY listingCount DESC
      LIMIT 5
    `);

    return success(res, {
      kpis: {
        users: users[0] || {},
        verifications: verifs[0] || { verifiedCount: 0, pendingCount: 0, rejectedCount: 0 },
        listings: listings[0] || {},
        transactions: transactions[0] || { totalTransactions: 0, completedTransactions: 0 },
        billing: billing[0] || { totalRevenue: 0, paidInvoices: 0 },
      },
      categories,
      locations,
      topSellers,
    });
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Basic system analytics for dashboard
app.get('/api/v1/admin/analytics', authenticateToken, requireRole('ADMIN'), async (req, res) => {
  try {
    const [uCount] = await pool.query('SELECT count(*) as totalUsers FROM stu_identity_db.users');
    const [lCount] = await pool.query('SELECT count(*) as totalListings FROM stu_listing_db.listings');
    const [tCount] = await pool.query('SELECT count(*) as totalTransactions FROM stu_transaction_db.transactions');
    const [bSum] = await pool.query('SELECT COALESCE(sum(amount), 0) as totalRevenue FROM stu_billing_db.invoices WHERE status = "PAID"');
    return success(res, {
      totalUsers: uCount[0].totalUsers,
      totalListings: lCount[0].totalListings,
      totalTransactions: tCount[0].totalTransactions,
      totalRevenue: bSum[0].totalRevenue,
    });
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// ==========================================
// ADMIN AUDIT LOGS ENDPOINT
// ==========================================

app.get('/api/v1/admin/logs', authenticateToken, requireRole('ADMIN'), async (req, res) => {
  try {
    const [logs] = await pool.query(`
      SELECT id, actor_id as actorId, actor_name as actorName, actor_role as actorRole,
             action, target_type as targetType, target_id as targetId,
             details, ip_address as ipAddress, created_at as createdAt
      FROM stu_identity_db.audit_logs
      ORDER BY id DESC
      LIMIT 200
    `);
    return success(res, logs);
  } catch (err) {
    return failure(res, err.message, 500);
  }
});

// Start Express Server
app.listen(PORT, async () => {
  console.log(`=======================================================`);
  console.log(`🚀 STU MARKETPLACE BACKEND API GATEWAY RUNNING ON PORT ${PORT}`);
  console.log(`🔗 Connecting to WampServer MySQL 8.0 on port 3306...`);
  console.log(`=======================================================`);
  await initDatabaseDefaults();
});

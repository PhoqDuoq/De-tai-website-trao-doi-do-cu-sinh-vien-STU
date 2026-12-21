package com.stu.marketplace.identity.controller;

import com.stu.marketplace.common.dto.ApiResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.nio.file.*;
import java.security.SecureRandom;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/v1/uploads")
public class UploadController {

    private static final Set<String> ALLOWED_FOLDERS = Set.of("listings", "avatars", "verifications", "chat", "reports");
    private static final Pattern DATA_URL_PATTERN = Pattern.compile("^data:(image/(?:jpeg|jpg|png|webp|gif));base64,(.+)$", Pattern.CASE_INSENSITIVE | Pattern.DOTALL);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final Path uploadsRoot;

    public UploadController(@Value("${stu.uploads.root-dir:server/uploads}") String rootDir) {
        Path p = Paths.get(rootDir);
        if (!p.isAbsolute()) {
            Path candidate = Paths.get(System.getProperty("user.dir")).resolve(p).normalize();
            if (!Files.exists(candidate)) {
                Path parentCandidate = Paths.get(System.getProperty("user.dir")).getParent();
                if (parentCandidate != null && Files.exists(parentCandidate.resolve(p))) {
                    candidate = parentCandidate.resolve(p).normalize();
                }
            }
            p = candidate;
        }
        this.uploadsRoot = p;
        for (String folder : ALLOWED_FOLDERS) {
            try {
                Files.createDirectories(this.uploadsRoot.resolve(folder));
            } catch (IOException ignored) {}
        }
    }

    @PostMapping("/base64")
    public ResponseEntity<ApiResponse<Map<String, Object>>> uploadBase64(@RequestBody Map<String, Object> body) {
        try {
            String dataUrl = body.get("dataUrl") != null ? body.get("dataUrl").toString() : "";
            String rawFileName = body.get("fileName") != null ? body.get("fileName").toString()
                    : (body.get("filename") != null ? body.get("filename").toString() : "image.jpg");
            String folder = body.get("folder") != null ? body.get("folder").toString() : "listings";
            String safeFolder = ALLOWED_FOLDERS.contains(folder) ? folder : "listings";

            if (dataUrl.isEmpty()) {
                return fail(400, "Vui lòng cung cấp dữ liệu hình ảnh hợp lệ");
            }
            Matcher m = DATA_URL_PATTERN.matcher(dataUrl.trim());
            if (!m.matches()) {
                return fail(400, "Định dạng ảnh không hợp lệ! Chỉ chấp nhận JPG, PNG, WEBP hoặc GIF.");
            }
            String mimeType = m.group(1).toLowerCase();
            String base64Part = m.group(2).replaceAll("\\s+", "");
            byte[] bytes = Base64.getDecoder().decode(base64Part);
            if (bytes.length > 5 * 1024 * 1024) {
                return fail(400, "Kích thước hình ảnh vượt quá giới hạn 5MB.");
            }

            String ext = switch (mimeType) {
                case "image/png" -> "png";
                case "image/webp" -> "webp";
                case "image/gif" -> "gif";
                default -> "jpg";
            };
            String cleaned = rawFileName.replaceAll("[^a-zA-Z0-9._-]", "_");
            int dot = cleaned.lastIndexOf('.');
            String baseName = (dot > 0 ? cleaned.substring(0, dot) : cleaned);
            if (baseName.isEmpty()) baseName = "upload";
            if (baseName.length() > 30) baseName = baseName.substring(0, 30);

            byte[] rnd = new byte[4];
            RANDOM.nextBytes(rnd);
            StringBuilder hex = new StringBuilder();
            for (byte b : rnd) hex.append(String.format("%02x", b));

            String finalName = System.currentTimeMillis() + "_" + hex + "_" + baseName + "." + ext;
            Path destDir = uploadsRoot.resolve(safeFolder);
            Files.createDirectories(destDir);
            Files.write(destDir.resolve(finalName), bytes);

            Map<String, Object> data = new LinkedHashMap<>();
            data.put("url", "/api/v1/uploads/" + safeFolder + "/" + finalName);
            data.put("mimeType", mimeType);
            data.put("size", bytes.length);
            return ResponseEntity.status(HttpStatus.CREATED)
                    .body(ApiResponse.created("Tải ảnh lên thành công!", data));
        } catch (Exception ex) {
            return fail(500, "Lỗi khi lưu hình ảnh: " + ex.getMessage());
        }
    }

    @GetMapping("/{folder}/{filename:.+}")
    public ResponseEntity<Resource> serveFile(@PathVariable String folder, @PathVariable String filename) {
        if (!ALLOWED_FOLDERS.contains(folder)) {
            return ResponseEntity.notFound().build();
        }
        String safeName = Paths.get(filename).getFileName().toString();
        Path filePath = uploadsRoot.resolve(folder).resolve(safeName).normalize();
        if (!filePath.startsWith(uploadsRoot) || !Files.exists(filePath)) {
            return ResponseEntity.notFound().build();
        }
        MediaType mediaType = MediaType.APPLICATION_OCTET_STREAM;
        String lower = safeName.toLowerCase();
        if (lower.endsWith(".png")) mediaType = MediaType.IMAGE_PNG;
        else if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) mediaType = MediaType.IMAGE_JPEG;
        else if (lower.endsWith(".gif")) mediaType = MediaType.IMAGE_GIF;
        else if (lower.endsWith(".webp")) mediaType = MediaType.parseMediaType("image/webp");

        return ResponseEntity.ok()
                .contentType(mediaType)
                .cacheControl(CacheControl.noCache())
                .body(new FileSystemResource(filePath));
    }

    private static <T> ResponseEntity<ApiResponse<T>> fail(int status, String message) {
        return ResponseEntity.status(status).body(ApiResponse.<T>builder().success(false).code(status).message(message).build());
    }
}

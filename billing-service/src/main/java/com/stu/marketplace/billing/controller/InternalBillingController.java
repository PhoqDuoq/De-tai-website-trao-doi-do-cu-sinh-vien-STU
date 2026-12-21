package com.stu.marketplace.billing.controller;

import com.stu.marketplace.common.dto.ApiResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/internal/billing")
@RequiredArgsConstructor
public class InternalBillingController {

    private final JdbcTemplate jdbcTemplate;

    @GetMapping("/stats")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getBillingStats() {
        Map<String, Object> row = jdbcTemplate.queryForMap(
                """
                SELECT COALESCE(SUM(CASE WHEN status = 'PAID' THEN amount ELSE 0 END), 0) AS totalRevenue,
                       COUNT(*) AS totalInvoices,
                       COALESCE(SUM(CASE WHEN status = 'PAID' THEN 1 ELSE 0 END), 0) AS paidInvoices
                FROM invoices
                """
        );
        return ResponseEntity.ok(ApiResponse.success(row));
    }
}

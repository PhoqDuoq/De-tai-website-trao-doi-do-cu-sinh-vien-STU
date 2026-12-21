package com.stu.marketplace.identity.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.stu.marketplace.common.dto.ApiResponse;
import com.stu.marketplace.common.exception.ErrorCode;
import com.stu.marketplace.identity.entity.AccountStatus;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

@Slf4j
@Component
@RequiredArgsConstructor
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final JwtTokenProvider tokenProvider;
    private final CustomUserDetailsService customUserDetailsService;
    private final ObjectMapper objectMapper;

    @Value("${stu.security.internal-service-key:stu-marketplace-internal-secret-key-2026}")
    private String internalServiceKey;

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        try {
            String internalKeyHeader = request.getHeader("X-Internal-Service-Key");
            if (StringUtils.hasText(internalKeyHeader) && internalKeyHeader.equals(internalServiceKey)) {
                UserPrincipal internalPrincipal = UserPrincipal.builder()
                        .id(0L)
                        .email("internal-service@stu.edu.vn")
                        .fullName("Internal Service")
                        .studentCode("INTERNAL")
                        .role("ADMIN")
                        .verificationStatus("VERIFIED")
                        .accountStatus(AccountStatus.ACTIVE)
                        .authorities(List.of(
                                new SimpleGrantedAuthority("ROLE_INTERNAL_SERVICE"),
                                new SimpleGrantedAuthority("ROLE_ADMIN")
                        ))
                        .build();
                UsernamePasswordAuthenticationToken auth =
                        new UsernamePasswordAuthenticationToken(internalPrincipal, null, internalPrincipal.getAuthorities());
                auth.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
                SecurityContextHolder.getContext().setAuthentication(auth);
                filterChain.doFilter(request, response);
                return;
            }

            String jwt = getJwtFromRequest(request);

            if (StringUtils.hasText(jwt) && tokenProvider.validateToken(jwt)) {
                Long userId = tokenProvider.getUserIdFromToken(jwt);
                UserDetails userDetails = customUserDetailsService.loadUserById(userId);

                if (!userDetails.isAccountNonLocked()) {
                    log.warn("Blocked request from locked/suspended user ID: {}", userId);
                    response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                    response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                    ApiResponse<Void> apiResponse = ApiResponse.error(
                            ErrorCode.ACCOUNT_LOCKED,
                            "Tài khoản STU của bạn đã bị KHÓA do vi phạm quy chế sàn. Mọi thao tác giao dịch, đăng bài và nhắn tin đã bị đình chỉ."
                    );
                    objectMapper.writeValue(response.getOutputStream(), apiResponse);
                    return;
                }

                if (!userDetails.isEnabled()) {
                    log.warn("Blocked request from disabled user ID: {}", userId);
                    response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                    response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                    ApiResponse<Void> apiResponse = ApiResponse.error(ErrorCode.ACCOUNT_DISABLED, "Tài khoản STU đã bị vô hiệu hóa");
                    objectMapper.writeValue(response.getOutputStream(), apiResponse);
                    return;
                }

                UsernamePasswordAuthenticationToken authentication =
                        new UsernamePasswordAuthenticationToken(userDetails, null, userDetails.getAuthorities());
                authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));

                SecurityContextHolder.getContext().setAuthentication(authentication);
            }
        } catch (Exception ex) {
            log.error("Could not set user authentication in security context", ex);
        }

        filterChain.doFilter(request, response);
    }

    private String getJwtFromRequest(HttpServletRequest request) {
        String bearerToken = request.getHeader("Authorization");
        if (StringUtils.hasText(bearerToken) && bearerToken.startsWith("Bearer ")) {
            return bearerToken.substring(7);
        }
        return null;
    }
}

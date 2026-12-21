package com.stu.marketplace.identity.security;

import com.stu.marketplace.identity.entity.AccountStatus;
import com.stu.marketplace.identity.entity.User;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.List;
import java.util.stream.Collectors;

@Getter
@AllArgsConstructor
@Builder
public class UserPrincipal implements UserDetails {

    private final Long id;
    private final String email;
    private final String fullName;
    private final String studentCode;
    private final String password;
    private final String role;
    private final String verificationStatus;
    private final Collection<? extends GrantedAuthority> authorities;
    private final AccountStatus accountStatus;

    public static UserPrincipal create(User user) {
        Collection<SimpleGrantedAuthority> authorities = user.getRoles().stream()
                .map(role -> new SimpleGrantedAuthority("ROLE_" + role.getCode()))
                .collect(Collectors.toSet());
        String primaryRole = user.getRoles().stream().findFirst().map(r -> r.getCode()).orElse("STUDENT");
        return UserPrincipal.builder()
                .id(user.getId())
                .email(user.getEmail())
                .fullName(user.getFullName())
                .studentCode(user.getStudentCode())
                .password(user.getPasswordHash())
                .role(primaryRole)
                .verificationStatus(user.getVerificationStatus() != null ? user.getVerificationStatus().name() : "UNVERIFIED")
                .authorities(authorities)
                .accountStatus(user.getAccountStatus())
                .build();
    }

    public static UserPrincipal fromRow(Long id, String email, String fullName, String studentCode,
                                        String passwordHash, String role, String statusStr, String verificationStatus) {
        String safeRole = (role == null || role.isBlank()) ? "STUDENT" : role.trim().toUpperCase();
        AccountStatus accStatus = parseStatus(statusStr);
        String verif = (verificationStatus == null || verificationStatus.isBlank())
                ? ("STUDENT".equals(safeRole) ? "UNVERIFIED" : "VERIFIED")
                : verificationStatus.trim().toUpperCase();
        return UserPrincipal.builder()
                .id(id)
                .email(email)
                .fullName(fullName)
                .studentCode(studentCode)
                .password(passwordHash)
                .role(safeRole)
                .verificationStatus(verif)
                .authorities(List.of(new SimpleGrantedAuthority("ROLE_" + safeRole)))
                .accountStatus(accStatus)
                .build();
    }

    public static AccountStatus parseStatus(String statusStr) {
        if (statusStr == null) return AccountStatus.ACTIVE;
        String s = statusStr.trim().toUpperCase();
        if ("LOCKED".equals(s) || "BANNED".equals(s)) return AccountStatus.LOCKED;
        if ("SUSPENDED".equals(s)) return AccountStatus.SUSPENDED;
        if ("DELETED".equals(s) || "DISABLED".equals(s)) return AccountStatus.DELETED;
        return AccountStatus.ACTIVE;
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return authorities;
    }

    @Override
    public String getPassword() {
        return password;
    }

    @Override
    public String getUsername() {
        return email;
    }

    @Override
    public boolean isAccountNonExpired() {
        return true;
    }

    @Override
    public boolean isAccountNonLocked() {
        return accountStatus != AccountStatus.LOCKED && accountStatus != AccountStatus.SUSPENDED;
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true;
    }

    @Override
    public boolean isEnabled() {
        return accountStatus == AccountStatus.ACTIVE;
    }
}

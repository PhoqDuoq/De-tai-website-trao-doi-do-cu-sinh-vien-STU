package com.stu.marketplace.listing.security;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;

@Getter
@AllArgsConstructor
@Builder
public class UserPrincipal implements UserDetails {

    private final Long id;
    private final String email;
    private final String fullName;
    private final String studentCode;
    private final String role;
    private final String verificationStatus;
    private final String accountStatus;
    private final Collection<? extends GrantedAuthority> authorities;

    public boolean isStaff() {
        return "ADMIN".equalsIgnoreCase(role) || "MODERATOR".equalsIgnoreCase(role)
                || (authorities != null && authorities.stream().anyMatch(a ->
                "ROLE_ADMIN".equals(a.getAuthority()) || "ROLE_MODERATOR".equals(a.getAuthority())));
    }

    public boolean isAdmin() {
        return "ADMIN".equalsIgnoreCase(role)
                || (authorities != null && authorities.stream().anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority())));
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return authorities;
    }

    @Override
    public String getPassword() {
        return null;
    }

    @Override
    public String getUsername() {
        return email != null ? email : (id != null ? id.toString() : "");
    }

    @Override
    public boolean isAccountNonExpired() {
        return true;
    }

    @Override
    public boolean isAccountNonLocked() {
        return !"LOCKED".equalsIgnoreCase(accountStatus) && !"BANNED".equalsIgnoreCase(accountStatus)
                && !"SUSPENDED".equalsIgnoreCase(accountStatus);
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true;
    }

    @Override
    public boolean isEnabled() {
        return "ACTIVE".equalsIgnoreCase(accountStatus);
    }
}

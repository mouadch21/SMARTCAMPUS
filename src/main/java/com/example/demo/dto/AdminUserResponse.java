package com.example.demo.dto;

public record AdminUserResponse(
        Long id,
        String email,
        String role,
        boolean active,
        boolean locked,
        String lockedUntil,
        int failedLoginAttempts
) {
}

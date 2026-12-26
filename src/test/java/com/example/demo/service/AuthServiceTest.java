package com.example.demo.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.example.demo.entity.User;
import com.example.demo.repository.UserRepository;
import java.time.LocalDateTime;
import java.util.Optional;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

class AuthServiceTest {

    private UserRepository userRepository;
    private PasswordEncoder passwordEncoder;
    private AuthService authService;
    private User user;

    @BeforeEach
    void setUp() {
        userRepository = org.mockito.Mockito.mock(UserRepository.class);
        passwordEncoder = new BCryptPasswordEncoder();
        authService = new AuthService(userRepository, passwordEncoder);
        user = new User(
            1L,
            "etudiant@smartcampus.ma",
            passwordEncoder.encode("password123"),
            true
        );
        when(userRepository.findByEmailForUpdate("etudiant@smartcampus.ma"))
                .thenReturn(Optional.of(user));
    }

    @Test
    void shouldAuthenticateWithCorrectCredentials() {
        assertTrue(authService.authenticate(
                "etudiant@smartcampus.ma",
                "password123"
        ));
        assertEquals(0, user.getFailedLoginAttempts());
        verify(userRepository).updateLoginState(user);
    }

    @Test
    void shouldRejectIncorrectPassword() {
        assertFalse(authService.authenticate(
                "etudiant@smartcampus.ma",
                "wrongpassword"
        ));
        assertEquals(1, user.getFailedLoginAttempts());
        assertFalse(user.isLocked());
        verify(userRepository).updateLoginState(user);
    }

    @Test
    void shouldLockUserAfterThreeFailedAttempts() {
        for (int attempt = 0; attempt < 3; attempt++) {
            assertFalse(authService.authenticate(
                    "etudiant@smartcampus.ma",
                    "wrongpassword"
            ));
        }

        assertTrue(user.isLocked());
        assertEquals(3, user.getFailedLoginAttempts());
        assertFalse(authService.authenticate(
                "etudiant@smartcampus.ma",
                "password123"
        ));
        org.mockito.Mockito.verify(userRepository, org.mockito.Mockito.times(3))
                .updateLoginState(user);
    }

    @Test
    void shouldSetTemporaryLockExpirationAfterThreeFailedAttempts() {
        for (int attempt = 0; attempt < 3; attempt++) {
            authService.authenticate("etudiant@smartcampus.ma", "wrongpassword");
        }

        assertTrue(user.isLocked());
        assertNotNull(user.getLockedUntil());
        assertTrue(user.getLockedUntil().isAfter(LocalDateTime.now().plusMinutes(14)));
        assertTrue(user.getLockedUntil().isBefore(LocalDateTime.now().plusMinutes(16)));
    }

    @Test
    void shouldUnlockAccountAutomaticallyOnceLockHasExpired() {
        for (int attempt = 0; attempt < 3; attempt++) {
            authService.authenticate("etudiant@smartcampus.ma", "wrongpassword");
        }
        user.setLockedUntil(LocalDateTime.now().minusMinutes(1));

        assertEquals(
                AuthService.LoginResult.SUCCESS,
                authService.login("etudiant@smartcampus.ma", "password123")
        );
        assertFalse(user.isLocked());
        assertNull(user.getLockedUntil());
        assertEquals(0, user.getFailedLoginAttempts());
    }

    @Test
    void shouldReportAccountLockedWhileTemporaryBlockIsActive() {
        user.setLocked(true);
        user.setFailedLoginAttempts(3);
        user.setLockedUntil(LocalDateTime.now().plusMinutes(10));

        assertEquals(
                AuthService.LoginResult.LOCKED,
                authService.login("etudiant@smartcampus.ma", "password123")
        );
        assertEquals(3, user.getFailedLoginAttempts());
        assertTrue(user.isLocked());
    }

    @Test
    void shouldResetFailedAttemptsAfterSuccessfulAuthentication() {
        authService.authenticate("etudiant@smartcampus.ma", "wrongpassword");
        authService.authenticate("etudiant@smartcampus.ma", "wrongpassword");

        assertTrue(authService.authenticate(
                "etudiant@smartcampus.ma",
                "password123"
        ));
        assertEquals(0, user.getFailedLoginAttempts());
        assertFalse(user.isLocked());
    }

    @Test
    void shouldRejectUnknownUser() {
        when(userRepository.findByEmailForUpdate("unknown@smartcampus.ma"))
                .thenReturn(Optional.empty());

        assertFalse(authService.authenticate("unknown@smartcampus.ma", "password123"));
    }

    @Test
    void shouldRejectInactiveUser() {
        user.setActive(false);

        assertFalse(authService.authenticate(
                "etudiant@smartcampus.ma",
                "password123"
        ));
        assertEquals(0, user.getFailedLoginAttempts());
        assertFalse(user.isLocked());
    }

    @Test
    void shouldRejectLockedUserWithoutIncreasingFailureCount() {
        user.setLocked(true);
        user.setFailedLoginAttempts(3);

        assertFalse(authService.authenticate("etudiant@smartcampus.ma", "password123"));
        assertEquals(3, user.getFailedLoginAttempts());
    }

    @Test
    void shouldNormalizeEmailForAuthentication() {
        assertTrue(authService.authenticate(" ETUDIANT@SMARTCAMPUS.MA ", "password123"));
    }

    @Test
    void shouldStoreHashedPasswordWhenRegistering() {
        authService.register("Etudiant@SmartCampus.ma", "password123");

        org.mockito.ArgumentCaptor<String> passwordHash =
                org.mockito.ArgumentCaptor.forClass(String.class);
        verify(userRepository).create(
                org.mockito.Mockito.eq("etudiant@smartcampus.ma"),
                passwordHash.capture()
        );
        assertTrue(passwordEncoder.matches("password123", passwordHash.getValue()));
    }

    @Test
    void shouldRejectInvalidRegistrationData() {
        assertFalse(authService.isValidRegistration("invalid-email", "password123"));
        assertFalse(authService.isValidRegistration("user@example.com", "short"));
        assertTrue(authService.isValidRegistration("user@example.com", "password123"));
    }

    @Test
    void shouldChangePasswordWhenCurrentPasswordMatches() {
        authService.changePassword("etudiant@smartcampus.ma", "password123", "nouveauPass123");

        org.mockito.ArgumentCaptor<String> passwordHash =
                org.mockito.ArgumentCaptor.forClass(String.class);
        verify(userRepository).updatePassword(
                org.mockito.Mockito.eq(1L),
                passwordHash.capture()
        );
        assertTrue(passwordEncoder.matches("nouveauPass123", passwordHash.getValue()));
    }

    @Test
    void shouldRejectPasswordChangeWithWrongCurrentPassword() {
        AuthException exception = org.junit.jupiter.api.Assertions.assertThrows(
                AuthException.class,
                () -> authService.changePassword("etudiant@smartcampus.ma", "mauvais", "nouveauPass123")
        );
        assertEquals("Mot de passe actuel incorrect.", exception.getMessage());
        org.mockito.Mockito.verify(userRepository, org.mockito.Mockito.never())
                .updatePassword(org.mockito.Mockito.anyLong(), org.mockito.Mockito.anyString());
    }

    @Test
    void shouldRejectPasswordChangeWithTooShortNewPassword() {
        AuthException exception = org.junit.jupiter.api.Assertions.assertThrows(
                AuthException.class,
                () -> authService.changePassword("etudiant@smartcampus.ma", "password123", "court")
        );
        assertTrue(exception.getMessage().contains("8 caractères"));
    }

    @Test
    void shouldRejectPasswordChangeWhenNewPasswordIsTheSame() {
        AuthException exception = org.junit.jupiter.api.Assertions.assertThrows(
                AuthException.class,
                () -> authService.changePassword("etudiant@smartcampus.ma", "password123", "password123")
        );
        assertTrue(exception.getMessage().contains("différent"));
    }

    @Test
    void shouldReturnUserRoleOrDefaultToUser() {
        user.setRole("ADMIN");
        when(userRepository.findByEmail("etudiant@smartcampus.ma")).thenReturn(Optional.of(user));
        when(userRepository.findByEmail("inconnu@smartcampus.ma")).thenReturn(Optional.empty());

        assertEquals("ADMIN", authService.roleOf("etudiant@smartcampus.ma"));
        assertEquals("USER", authService.roleOf("inconnu@smartcampus.ma"));
    }
}

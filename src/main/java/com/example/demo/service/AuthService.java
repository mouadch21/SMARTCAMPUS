package com.example.demo.service;

import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.Locale;
import java.util.regex.Pattern;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.example.demo.entity.User;
import com.example.demo.repository.UserRepository;

@Service
public class AuthService {

    private static final int MAX_FAILED_LOGIN_ATTEMPTS = 3;
    private static final int LOCK_DURATION_MINUTES = 15;
    private static final int MIN_PASSWORD_LENGTH = 8;
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");

    /** Resultat d'une tentative de connexion. */
    public enum LoginResult {
        SUCCESS,
        INVALID_CREDENTIALS,
        LOCKED
    }

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public AuthService(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    public boolean isValidRegistration(String email, String password) {
        return email != null
                && EMAIL_PATTERN.matcher(email.trim()).matches()
                && password != null
                && password.length() >= MIN_PASSWORD_LENGTH
                && password.getBytes(StandardCharsets.UTF_8).length <= 72;
    }

    @Transactional
    public void register(String email, String password) {
        String normalizedEmail = normalizeEmail(email);
        userRepository.create(normalizedEmail, passwordEncoder.encode(password));
    }

    @Transactional
    public boolean authenticate(String email, String password) {
        return login(email, password) == LoginResult.SUCCESS;
    }

    /**
     * Tente une connexion. Apres 3 echecs, le compte est bloque temporairement
     * pendant 15 minutes puis se debloque automatiquement.
     */
    @Transactional
    public LoginResult login(String email, String password) {
        if (email == null || password == null) {
            return LoginResult.INVALID_CREDENTIALS;
        }

        User user = userRepository.findByEmailForUpdate(normalizeEmail(email)).orElse(null);
        if (user == null || !user.isActive()) {
            return LoginResult.INVALID_CREDENTIALS;
        }

        if (user.isLocked()) {
            if (!isLockExpired(user)) {
                return LoginResult.LOCKED;
            }
            // Blocage expire : on remet le compte a zero avant de verifier le mot de passe.
            user.setLocked(false);
            user.setLockedUntil(null);
            user.setFailedLoginAttempts(0);
            userRepository.updateLoginState(user);
        }

        if (passwordEncoder.matches(password, user.getPasswordHash())) {
            user.setFailedLoginAttempts(0);
            user.setLocked(false);
            user.setLockedUntil(null);
            userRepository.updateLoginState(user);
            return LoginResult.SUCCESS;
        }

        user.setFailedLoginAttempts(user.getFailedLoginAttempts() + 1);
        if (user.getFailedLoginAttempts() >= MAX_FAILED_LOGIN_ATTEMPTS) {
            user.setLocked(true);
            user.setLockedUntil(LocalDateTime.now().plusMinutes(LOCK_DURATION_MINUTES));
        }
        userRepository.updateLoginState(user);

        return LoginResult.INVALID_CREDENTIALS;
    }

    private static boolean isLockExpired(User user) {
        LocalDateTime lockedUntil = user.getLockedUntil();
        return lockedUntil != null && !lockedUntil.isAfter(LocalDateTime.now());
    }

    private String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}

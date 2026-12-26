package com.example.demo.service;

import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.Locale;
import java.util.regex.Pattern;

import org.springframework.http.HttpStatus;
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
        return isValidEmail(email) && isValidPassword(password);
    }

    public static boolean isValidEmail(String email) {
        return email != null && EMAIL_PATTERN.matcher(email.trim()).matches();
    }

    public static boolean isValidPassword(String password) {
        return password != null
                && password.length() >= MIN_PASSWORD_LENGTH
                && password.getBytes(StandardCharsets.UTF_8).length <= 72;
    }

    /** Role de l'utilisateur (USER par defaut), utilise pour signer le jeton JWT. */
    public String roleOf(String email) {
        if (email == null || email.isBlank()) {
            return "USER";
        }
        return userRepository.findByEmail(normalizeEmail(email))
                .map(User::getRole)
                .filter(role -> role != null && !role.isBlank())
                .map(role -> role.trim().toUpperCase(Locale.ROOT))
                .orElse("USER");
    }

    /** Change le mot de passe de l'utilisateur connecte apres verification de l'actuel. */
    @Transactional
    public void changePassword(String email, String currentPassword, String newPassword) {
        User user = userRepository.findByEmailForUpdate(normalizeEmail(email))
                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "Compte introuvable."));
        if (!user.isActive()) {
            throw new AuthException(HttpStatus.FORBIDDEN, "Ce compte est désactivé.");
        }
        if (currentPassword == null || !passwordEncoder.matches(currentPassword, user.getPasswordHash())) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "Mot de passe actuel incorrect.");
        }
        if (!isValidPassword(newPassword)) {
            throw new AuthException(HttpStatus.BAD_REQUEST,
                    "Le nouveau mot de passe doit contenir au moins 8 caractères.");
        }
        if (passwordEncoder.matches(newPassword, user.getPasswordHash())) {
            throw new AuthException(HttpStatus.BAD_REQUEST,
                    "Le nouveau mot de passe doit être différent de l'actuel.");
        }
        String encoded = passwordEncoder.encode(newPassword);
        user.setPasswordHash(encoded);
        userRepository.updatePassword(user.getId(), encoded);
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

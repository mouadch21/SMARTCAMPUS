package com.example.demo.service;

import com.example.demo.entity.User;
import com.example.demo.repository.PasswordResetTokenRepository;
import com.example.demo.repository.UserRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Reinitialisation du mot de passe par jeton a usage unique (valable 15 minutes par defaut).
 * En mode demonstration, le jeton peut etre renvoye dans la reponse (app.password-reset.expose-token).
 */
@Service
public class PasswordResetService {

    public static final String GENERIC_MESSAGE =
            "Si un compte existe pour cette adresse, un lien de réinitialisation a été généré.";

    public record ForgotPasswordResult(String message, String resetToken) {}

    private static final int TOKEN_BYTES = 32;

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final PasswordResetTokenRepository tokenRepository;
    private final long expirationMinutes;
    private final boolean exposeToken;
    private final SecureRandom secureRandom = new SecureRandom();

    public PasswordResetService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            PasswordResetTokenRepository tokenRepository,
            @Value("${app.password-reset.expiration-minutes:15}") long expirationMinutes,
            @Value("${app.password-reset.expose-token:true}") boolean exposeToken
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.tokenRepository = tokenRepository;
        this.expirationMinutes = expirationMinutes;
        this.exposeToken = exposeToken;
    }

    @Transactional
    public ForgotPasswordResult forgotPassword(String rawEmail) {
        if (!AuthService.isValidEmail(rawEmail)) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "Adresse courriel invalide.");
        }
        String email = rawEmail.trim().toLowerCase(Locale.ROOT);
        User user = userRepository.findByEmail(email).orElse(null);
        if (user == null || !user.isActive()) {
            return new ForgotPasswordResult(GENERIC_MESSAGE, null);
        }

        String token = generateToken();
        tokenRepository.deleteByUserId(user.getId());
        tokenRepository.insert(
                user.getId(),
                hashToken(token),
                LocalDateTime.now().plusMinutes(expirationMinutes)
        );
        return new ForgotPasswordResult(GENERIC_MESSAGE, exposeToken ? token : null);
    }

    @Transactional
    public void resetPassword(String rawToken, String newPassword) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new AuthException(HttpStatus.BAD_REQUEST,
                    "Lien de réinitialisation invalide ou expiré.");
        }
        if (!AuthService.isValidPassword(newPassword)) {
            throw new AuthException(HttpStatus.BAD_REQUEST,
                    "Le nouveau mot de passe doit contenir au moins 8 caractères.");
        }

        LocalDateTime now = LocalDateTime.now();
        PasswordResetTokenRepository.ResetToken token = tokenRepository
                .findValidByHash(hashToken(rawToken.trim()), now)
                .orElseThrow(() -> new AuthException(HttpStatus.BAD_REQUEST,
                        "Lien de réinitialisation invalide ou expiré."));
        User user = userRepository.findById(token.userId())
                .orElseThrow(() -> new AuthException(HttpStatus.BAD_REQUEST,
                        "Lien de réinitialisation invalide ou expiré."));
        if (!user.isActive()) {
            throw new AuthException(HttpStatus.FORBIDDEN, "Ce compte est désactivé.");
        }

        userRepository.updatePasswordAndUnlock(user.getId(), passwordEncoder.encode(newPassword));
        tokenRepository.markUsed(token.id(), now);
    }

    private String generateToken() {
        byte[] bytes = new byte[TOKEN_BYTES];
        secureRandom.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static String hashToken(String token) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 indisponible.", exception);
        }
    }
}

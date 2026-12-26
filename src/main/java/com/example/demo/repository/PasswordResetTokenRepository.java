package com.example.demo.repository;

import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

@Repository
public class PasswordResetTokenRepository {

    public record ResetToken(Long id, Long userId, LocalDateTime expiresAt, LocalDateTime usedAt) {}

    private static final RowMapper<ResetToken> TOKEN_ROW_MAPPER = (resultSet, rowNumber) -> {
        Timestamp expiresAt = resultSet.getTimestamp("expires_at");
        Timestamp usedAt = resultSet.getTimestamp("used_at");
        return new ResetToken(
                resultSet.getLong("id"),
                resultSet.getLong("user_id"),
                expiresAt == null ? null : expiresAt.toLocalDateTime(),
                usedAt == null ? null : usedAt.toLocalDateTime()
        );
    };

    private final JdbcTemplate jdbcTemplate;

    public PasswordResetTokenRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public void insert(Long userId, String tokenHash, LocalDateTime expiresAt) {
        jdbcTemplate.update(
                "INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)",
                userId,
                tokenHash,
                Timestamp.valueOf(expiresAt)
        );
    }

    public Optional<ResetToken> findValidByHash(String tokenHash, LocalDateTime now) {
        List<ResetToken> tokens = jdbcTemplate.query(
                "SELECT id, user_id, expires_at, used_at FROM password_reset_tokens "
                        + "WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?",
                TOKEN_ROW_MAPPER,
                tokenHash,
                Timestamp.valueOf(now)
        );
        return tokens.stream().findFirst();
    }

    public void markUsed(Long id, LocalDateTime usedAt) {
        jdbcTemplate.update(
                "UPDATE password_reset_tokens SET used_at = ? WHERE id = ?",
                Timestamp.valueOf(usedAt),
                id
        );
    }

    public void deleteByUserId(Long userId) {
        jdbcTemplate.update("DELETE FROM password_reset_tokens WHERE user_id = ?", userId);
    }
}

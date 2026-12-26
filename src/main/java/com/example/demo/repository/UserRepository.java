package com.example.demo.repository;

import com.example.demo.entity.User;
import java.sql.Timestamp;
import java.sql.Types;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

@Repository
public class UserRepository {

    private static final String BASE_SELECT =
            "SELECT id, email, password_hash, active, failed_login_attempts, locked, locked_until, role "
                    + "FROM users ";

    private static final RowMapper<User> USER_ROW_MAPPER = (resultSet, rowNumber) -> {
        User user = new User(
                resultSet.getLong("id"),
                resultSet.getString("email"),
                resultSet.getString("password_hash"),
                resultSet.getBoolean("active")
        );
        user.setFailedLoginAttempts(resultSet.getInt("failed_login_attempts"));
        user.setLocked(resultSet.getBoolean("locked"));
        Timestamp lockedUntil = resultSet.getTimestamp("locked_until");
        if (lockedUntil != null) {
            user.setLockedUntil(lockedUntil.toLocalDateTime());
        }
        String role = resultSet.getString("role");
        user.setRole(role == null || role.isBlank() ? "USER" : role);
        return user;
    };

    private final JdbcTemplate jdbcTemplate;

    public UserRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public Optional<User> findByEmailForUpdate(String email) {
        List<User> users = jdbcTemplate.query(
                BASE_SELECT + "WHERE email = ? FOR UPDATE",
                USER_ROW_MAPPER,
                email
        );
        return users.stream().findFirst();
    }

    public Optional<User> findByEmail(String email) {
        List<User> users = jdbcTemplate.query(
                BASE_SELECT + "WHERE email = ?",
                USER_ROW_MAPPER,
                email
        );
        return users.stream().findFirst();
    }

    public Optional<User> findById(Long id) {
        List<User> users = jdbcTemplate.query(
                BASE_SELECT + "WHERE id = ?",
                USER_ROW_MAPPER,
                id
        );
        return users.stream().findFirst();
    }

    public List<User> findAll() {
        return jdbcTemplate.query(BASE_SELECT + "ORDER BY email", USER_ROW_MAPPER);
    }

    public void create(String email, String passwordHash) {
        createWithRole(email, passwordHash, "USER");
    }

    public void createWithRole(String email, String passwordHash, String role) {
        jdbcTemplate.update(
                "INSERT INTO users (email, password_hash, active, role) VALUES (?, ?, TRUE, ?)",
                email,
                passwordHash,
                role == null || role.isBlank() ? "USER" : role
        );
    }

    public void updateLoginState(User user) {
        jdbcTemplate.update(
                "UPDATE users SET failed_login_attempts = ?, locked = ?, locked_until = ? WHERE id = ?",
                statement -> {
                    statement.setInt(1, user.getFailedLoginAttempts());
                    statement.setBoolean(2, user.isLocked());
                    if (user.getLockedUntil() == null) {
                        statement.setNull(3, Types.TIMESTAMP);
                    } else {
                        statement.setTimestamp(3, Timestamp.valueOf(user.getLockedUntil()));
                    }
                    statement.setLong(4, user.getId());
                }
        );
    }

    public void updatePassword(Long id, String passwordHash) {
        jdbcTemplate.update(
                "UPDATE users SET password_hash = ? WHERE id = ?",
                passwordHash,
                id
        );
    }

    public void updatePasswordAndUnlock(Long id, String passwordHash) {
        jdbcTemplate.update(
                "UPDATE users SET password_hash = ?, failed_login_attempts = 0, locked = FALSE, "
                        + "locked_until = NULL WHERE id = ?",
                passwordHash,
                id
        );
    }

    public void updateActive(Long id, boolean active) {
        jdbcTemplate.update("UPDATE users SET active = ? WHERE id = ?", active, id);
    }

    public void unlock(Long id) {
        jdbcTemplate.update(
                "UPDATE users SET failed_login_attempts = 0, locked = FALSE, locked_until = NULL WHERE id = ?",
                id
        );
    }

    public void updateRole(Long id, String role) {
        jdbcTemplate.update("UPDATE users SET role = ? WHERE id = ?", role, id);
    }
}

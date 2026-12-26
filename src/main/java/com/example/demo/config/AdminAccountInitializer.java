package com.example.demo.config;

import com.example.demo.entity.User;
import com.example.demo.repository.UserRepository;
import com.example.demo.service.AuthService;
import java.util.Locale;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Cree le compte administrateur initial (ou promeut le compte existant) au demarrage.
 * Configure par ADMIN_EMAIL / ADMIN_PASSWORD ; desactivable avec app.admin.bootstrap-enabled=false.
 */
@Component
public class AdminAccountInitializer implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminAccountInitializer.class);
    private static final String DEFAULT_PASSWORD = "Admin@12345";

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final String adminEmail;
    private final String adminPassword;
    private final boolean enabled;

    public AdminAccountInitializer(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            @Value("${app.admin.email:admin@smartcampus.local}") String adminEmail,
            @Value("${app.admin.password:Admin@12345}") String adminPassword,
            @Value("${app.admin.bootstrap-enabled:true}") boolean enabled
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.adminEmail = adminEmail;
        this.adminPassword = adminPassword;
        this.enabled = enabled;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (!enabled) {
            return;
        }
        String email = adminEmail == null ? "" : adminEmail.trim().toLowerCase(Locale.ROOT);
        if (!AuthService.isValidEmail(email)) {
            log.warn("ADMIN_EMAIL invalide : compte administrateur non initialisé.");
            return;
        }

        Optional<User> existing = userRepository.findByEmail(email);
        if (existing.isEmpty()) {
            String password = AuthService.isValidPassword(adminPassword) ? adminPassword : DEFAULT_PASSWORD;
            userRepository.createWithRole(email, passwordEncoder.encode(password), "ADMIN");
            log.info("Compte administrateur initialisé : {}", email);
        } else if (!existing.get().isAdmin()) {
            userRepository.updateRole(existing.get().getId(), "ADMIN");
            log.info("Compte {} promu administrateur.", email);
        }
    }
}

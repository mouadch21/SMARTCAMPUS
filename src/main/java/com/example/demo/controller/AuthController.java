package com.example.demo.controller;

import com.example.demo.dto.ChangePasswordRequest;
import com.example.demo.dto.ForgotPasswordRequest;
import com.example.demo.dto.ForgotPasswordResponse;
import com.example.demo.dto.LoginRequest;
import com.example.demo.dto.LoginResponse;
import com.example.demo.dto.RegisterRequest;
import com.example.demo.dto.ResetPasswordRequest;
import com.example.demo.service.AuthException;
import com.example.demo.service.AuthService;
import com.example.demo.service.JwtService;
import com.example.demo.service.PasswordResetService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.security.Principal;
import java.util.Locale;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
@Tag(name = "Authentification", description = "Création de compte, connexion et mot de passe")
public class AuthController {

    private final AuthService authService;
    private final JwtService jwtService;
    private final PasswordResetService passwordResetService;

    public AuthController(
            AuthService authService,
            JwtService jwtService,
            PasswordResetService passwordResetService
    ) {
        this.authService = authService;
        this.jwtService = jwtService;
        this.passwordResetService = passwordResetService;
    }

    @PostMapping("/register")
    @Operation(summary = "Créer un compte utilisateur")
    public ResponseEntity<String> register(@RequestBody RegisterRequest request) {
        if (request == null || !authService.isValidRegistration(request.email(), request.password())) {
            return ResponseEntity.badRequest().body("Adresse courriel ou mot de passe invalide.");
        }

        try {
            authService.register(request.email(), request.password());
            return ResponseEntity.status(HttpStatus.CREATED).body("Compte créé.");
        } catch (DuplicateKeyException exception) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body("Cette adresse courriel est déjà utilisée.");
        }
    }

    @PostMapping("/login")
    @Operation(summary = "Se connecter")
    public ResponseEntity<?> login(@RequestBody LoginRequest request) {
        if (request == null) {
            return ResponseEntity.badRequest().body("Adresse courriel et mot de passe requis.");
        }

        AuthService.LoginResult result = authService.login(request.email(), request.password());
        if (result == AuthService.LoginResult.SUCCESS) {
            String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
            String role = authService.roleOf(normalizedEmail);
            String token = jwtService.generateToken(normalizedEmail, role);
            return ResponseEntity.ok(new LoginResponse(token, "Bearer"));
        }

        if (result == AuthService.LoginResult.LOCKED) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body("Compte temporairement bloqué après plusieurs tentatives échouées. "
                            + "Réessayez dans 15 minutes.");
        }

        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body("Adresse courriel ou mot de passe incorrect.");
    }

    @PutMapping("/password")
    @Operation(summary = "Changer le mot de passe de l'utilisateur connecté")
    public ResponseEntity<String> changePassword(
            @RequestBody(required = false) ChangePasswordRequest request,
            Principal principal
    ) {
        if (request == null) {
            return ResponseEntity.badRequest().body("Mots de passe requis.");
        }
        try {
            authService.changePassword(
                    principal.getName(),
                    request.currentPassword(),
                    request.newPassword()
            );
            return ResponseEntity.ok("Mot de passe modifié avec succès.");
        } catch (AuthException exception) {
            return ResponseEntity.status(exception.getStatus()).body(exception.getMessage());
        }
    }

    @PostMapping("/forgot-password")
    @Operation(summary = "Demander un lien de réinitialisation du mot de passe")
    public ResponseEntity<?> forgotPassword(@RequestBody(required = false) ForgotPasswordRequest request) {
        if (request == null) {
            return ResponseEntity.badRequest().body("Adresse courriel requise.");
        }
        try {
            PasswordResetService.ForgotPasswordResult result =
                    passwordResetService.forgotPassword(request.email());
            return ResponseEntity.ok(new ForgotPasswordResponse(result.message(), result.resetToken()));
        } catch (AuthException exception) {
            return ResponseEntity.status(exception.getStatus()).body(exception.getMessage());
        }
    }

    @PostMapping("/reset-password")
    @Operation(summary = "Réinitialiser le mot de passe avec un jeton")
    public ResponseEntity<String> resetPassword(@RequestBody(required = false) ResetPasswordRequest request) {
        if (request == null) {
            return ResponseEntity.badRequest().body("Jeton et nouveau mot de passe requis.");
        }
        try {
            passwordResetService.resetPassword(request.token(), request.newPassword());
            return ResponseEntity.ok("Mot de passe réinitialisé avec succès.");
        } catch (AuthException exception) {
            return ResponseEntity.status(exception.getStatus()).body(exception.getMessage());
        }
    }
}

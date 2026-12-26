package com.example.demo.controller;

import static org.hamcrest.Matchers.containsString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

import com.example.demo.service.AuthService;
import com.example.demo.service.JwtService;
import com.example.demo.service.PasswordResetService;
import com.example.demo.config.SecurityConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(AuthController.class)
@Import(SecurityConfiguration.class)
class AuthControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private AuthService authService;

    @MockBean
    private JwtService jwtService;

    @MockBean
    private PasswordResetService passwordResetService;

    @Test
    void shouldReturnOkForValidLogin() throws Exception {
        when(authService.login("user@example.com", "password123"))
                .thenReturn(AuthService.LoginResult.SUCCESS);
        when(authService.roleOf("user@example.com")).thenReturn("USER");
        when(jwtService.generateToken("user@example.com", "USER")).thenReturn("test-jwt-token");

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"user@example.com","password":"password123"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").value("test-jwt-token"))
                .andExpect(jsonPath("$.tokenType").value("Bearer"));
    }

    @Test
    void shouldReturnUnauthorizedForInvalidLogin() throws Exception {
        when(authService.login("user@example.com", "wrongpass"))
                .thenReturn(AuthService.LoginResult.INVALID_CREDENTIALS);

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"user@example.com","password":"wrongpass"}
                                """))
                .andExpect(status().isUnauthorized())
                .andExpect(content().string(containsString("mot de passe incorrect")));
    }

    @Test
    void shouldReturnClearMessageWhenAccountIsTemporarilyLocked() throws Exception {
        when(authService.login("user@example.com", "password123"))
                .thenReturn(AuthService.LoginResult.LOCKED);

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"user@example.com","password":"password123"}
                                """))
                .andExpect(status().isUnauthorized())
                .andExpect(content().string(containsString("temporairement bloqué")))
                .andExpect(content().string(containsString("15 minutes")));
    }

    @Test
    void shouldCreateAccountForValidRegistration() throws Exception {
        when(authService.isValidRegistration("user@example.com", "password123")).thenReturn(true);

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"user@example.com","password":"password123"}
                                """))
                .andExpect(status().isCreated());
    }

    @Test
    void shouldRejectInvalidRegistration() throws Exception {
        when(authService.isValidRegistration("bad-email", "short")).thenReturn(false);

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"bad-email","password":"short"}
                                """))
                .andExpect(status().isBadRequest());
    }
}

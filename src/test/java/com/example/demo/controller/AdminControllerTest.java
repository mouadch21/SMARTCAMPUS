package com.example.demo.controller;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.example.demo.service.JwtService;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:admin;DB_CLOSE_DELAY=-1",
        "spring.datasource.username=sa",
        "spring.datasource.password="
})
@AutoConfigureMockMvc
class AdminControllerTest {

    private static final String ADMIN_EMAIL = "admin@test.ma";
    private static final String USER_EMAIL = "user@test.ma";
    private static final String LOCKED_EMAIL = "locked@test.ma";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private PasswordEncoder passwordEncoder;

    private Long adminId;
    private Long userId;
    private Long lockedId;
    private Long roomId;

    @BeforeEach
    void setUp() {
        jdbcTemplate.update("DELETE FROM password_reset_tokens");
        jdbcTemplate.update("DELETE FROM reservations");
        jdbcTemplate.update("DELETE FROM room_equipment");
        jdbcTemplate.update("DELETE FROM rooms");
        jdbcTemplate.update("DELETE FROM users");

        String hash = passwordEncoder.encode("password123");
        jdbcTemplate.update(
                "INSERT INTO users (email, password_hash, active, role) VALUES (?, ?, TRUE, 'ADMIN')",
                ADMIN_EMAIL, hash
        );
        jdbcTemplate.update(
                "INSERT INTO users (email, password_hash, active, role) VALUES (?, ?, TRUE, 'USER')",
                USER_EMAIL, hash
        );
        jdbcTemplate.update(
                "INSERT INTO users (email, password_hash, active, failed_login_attempts, locked, locked_until, role) "
                        + "VALUES (?, ?, TRUE, 3, TRUE, ?, 'USER')",
                LOCKED_EMAIL, hash, Timestamp.valueOf(LocalDateTime.now().plusMinutes(10))
        );
        adminId = jdbcTemplate.queryForObject("SELECT id FROM users WHERE email = ?", Long.class, ADMIN_EMAIL);
        userId = jdbcTemplate.queryForObject("SELECT id FROM users WHERE email = ?", Long.class, USER_EMAIL);
        lockedId = jdbcTemplate.queryForObject("SELECT id FROM users WHERE email = ?", Long.class, LOCKED_EMAIL);

        jdbcTemplate.update("INSERT INTO rooms (name, capacity) VALUES (?, ?)", "Salle Test", 20);
        roomId = jdbcTemplate.queryForObject("SELECT id FROM rooms WHERE name = 'Salle Test'", Long.class);
        jdbcTemplate.update(
                "INSERT INTO room_equipment (room_id, equipment) VALUES (?, ?)", roomId, "Projecteur"
        );
        jdbcTemplate.update(
                "INSERT INTO reservations (user_email, room_id, date, time_slot) VALUES (?, ?, CAST(? AS DATE), ?)",
                USER_EMAIL, roomId, "2026-12-20", "10:00-12:00"
        );
    }

    private String adminToken() {
        return "Bearer " + jwtService.generateToken(ADMIN_EMAIL, "ADMIN");
    }

    private String userToken() {
        return "Bearer " + jwtService.generateToken(USER_EMAIL, "USER");
    }

    @Test
    void listsUsersForAdminWithoutPasswordHash() throws Exception {
        mockMvc.perform(get("/api/admin/users").header("Authorization", adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[?(@.email == 'user@test.ma')].role").value("USER"))
                .andExpect(jsonPath("$[?(@.email == 'admin@test.ma')].role").value("ADMIN"))
                .andExpect(jsonPath("$[?(@.email == 'locked@test.ma')].locked").value(true))
                .andExpect(jsonPath("$[?(@.email == 'user@test.ma')].passwordHash").doesNotExist());
    }

    @Test
    void rejectsAdminEndpointsForNonAdminUsers() throws Exception {
        mockMvc.perform(get("/api/admin/users").header("Authorization", userToken()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/admin/reservations").header("Authorization", userToken()))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/admin/rooms")
                        .header("Authorization", userToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Interdite\",\"capacity\":10,\"equipment\":[]}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void rejectsAdminEndpointsWithoutAuthentication() throws Exception {
        mockMvc.perform(get("/api/admin/users"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/admin/reservations"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void unlocksLockedAccount() throws Exception {
        mockMvc.perform(post("/api/admin/users/" + lockedId + "/unlock")
                        .header("Authorization", adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.locked").value(false))
                .andExpect(jsonPath("$.failedLoginAttempts").value(0));

        Boolean locked = jdbcTemplate.queryForObject(
                "SELECT locked FROM users WHERE id = ?", Boolean.class, lockedId
        );
        org.junit.jupiter.api.Assertions.assertEquals(Boolean.FALSE, locked);
    }

    @Test
    void deactivatesAndReactivatesUserAccount() throws Exception {
        mockMvc.perform(post("/api/admin/users/" + userId + "/deactivate")
                        .header("Authorization", adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"user@test.ma\",\"password\":\"password123\"}"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/admin/users/" + userId + "/activate")
                        .header("Authorization", adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(true));

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"user@test.ma\",\"password\":\"password123\"}"))
                .andExpect(status().isOk());
    }

    @Test
    void preventsAdminFromDeactivatingOwnAccount() throws Exception {
        mockMvc.perform(post("/api/admin/users/" + adminId + "/deactivate")
                        .header("Authorization", adminToken()))
                .andExpect(status().isBadRequest())
                .andExpect(content().string(containsString("propre compte")));
    }

    @Test
    void listsAllReservationsWithOwnerForAdmin() throws Exception {
        mockMvc.perform(get("/api/admin/reservations").header("Authorization", adminToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].ownerEmail").value(USER_EMAIL))
                .andExpect(jsonPath("$[0].roomName").value("Salle Test"))
                .andExpect(jsonPath("$[0].date").value("2026-12-20"))
                .andExpect(jsonPath("$[0].timeSlot").value("10:00-12:00"));
    }

    @Test
    void createsRoomWithDeduplicatedEquipment() throws Exception {
        mockMvc.perform(post("/api/admin/rooms")
                        .header("Authorization", adminToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Nouvelle Salle","capacity":25,
                                 "equipment":["Projecteur","Wi-Fi","projecteur"," "]}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Nouvelle Salle"))
                .andExpect(jsonPath("$.capacity").value(25))
                .andExpect(jsonPath("$.equipment.length()").value(2));
    }

    @Test
    void rejectsDuplicateRoomNameIgnoringCase() throws Exception {
        mockMvc.perform(post("/api/admin/rooms")
                        .header("Authorization", adminToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"salle test\",\"capacity\":10,\"equipment\":[]}"))
                .andExpect(status().isConflict())
                .andExpect(content().string(containsString("existe déjà")));
    }

    @Test
    void rejectsInvalidRoomData() throws Exception {
        mockMvc.perform(post("/api/admin/rooms")
                        .header("Authorization", adminToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\" \",\"capacity\":10,\"equipment\":[]}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/admin/rooms")
                        .header("Authorization", adminToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Salle Z\",\"capacity\":0,\"equipment\":[]}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void updatesRoomAndReplacesEquipment() throws Exception {
        mockMvc.perform(put("/api/admin/rooms/" + roomId)
                        .header("Authorization", adminToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Salle Modifiée\",\"capacity\":30,\"equipment\":[\"Écran\"]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Salle Modifiée"))
                .andExpect(jsonPath("$.capacity").value(30))
                .andExpect(jsonPath("$.equipment.length()").value(1))
                .andExpect(jsonPath("$.equipment[0]").value("Écran"));

        mockMvc.perform(put("/api/admin/rooms/99999")
                        .header("Authorization", adminToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Fantôme\",\"capacity\":10,\"equipment\":[]}"))
                .andExpect(status().isNotFound());
    }

    @Test
    void deletesRoomOnlyWhenItHasNoReservation() throws Exception {
        mockMvc.perform(delete("/api/admin/rooms/" + roomId)
                        .header("Authorization", adminToken()))
                .andExpect(status().isConflict())
                .andExpect(content().string(containsString("réservations existent")));

        mockMvc.perform(post("/api/admin/rooms")
                        .header("Authorization", adminToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Salle Vide\",\"capacity\":12,\"equipment\":[]}"))
                .andExpect(status().isCreated());
        Long emptyRoomId = jdbcTemplate.queryForObject(
                "SELECT id FROM rooms WHERE name = 'Salle Vide'", Long.class
        );

        mockMvc.perform(delete("/api/admin/rooms/" + emptyRoomId)
                        .header("Authorization", adminToken()))
                .andExpect(status().isNoContent());
        Integer remaining = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM rooms WHERE id = ?", Integer.class, emptyRoomId
        );
        org.junit.jupiter.api.Assertions.assertEquals(0, remaining);
    }
}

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
import java.time.LocalDate;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:reservations;DB_CLOSE_DELAY=-1",
        "spring.datasource.username=sa",
        "spring.datasource.password="
})
@AutoConfigureMockMvc
class ReservationControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private Long roomId;
    private Long reservationId;

    private static final String USER_EMAIL  = "etudiant@smartcampus.ma";
    private static final String OTHER_EMAIL = "autre@smartcampus.ma";

    @BeforeEach
    void setUp() {
        jdbcTemplate.update("DELETE FROM reservations");
        jdbcTemplate.update("DELETE FROM room_equipment");
        jdbcTemplate.update("DELETE FROM rooms");

        jdbcTemplate.update("INSERT INTO rooms (name, capacity) VALUES (?, ?)", "Salle Test", 20);
        roomId = jdbcTemplate.queryForObject("SELECT id FROM rooms WHERE name = 'Salle Test'", Long.class);

        jdbcTemplate.update(
                "INSERT INTO reservations (user_email, room_id, date, time_slot) VALUES (?, ?, CAST(? AS DATE), ?)",
                USER_EMAIL, roomId, "2026-12-01", "09:00-11:00"
        );
        reservationId = jdbcTemplate.queryForObject(
                "SELECT id FROM reservations WHERE user_email = ?", Long.class, USER_EMAIL
        );
    }

    @Test
    void returnsOnlyReservationsOfAuthenticatedUser() throws Exception {
        jdbcTemplate.update(
                "INSERT INTO reservations (user_email, room_id, date, time_slot) VALUES (?, ?, CAST(? AS DATE), ?)",
                OTHER_EMAIL, roomId, "2026-12-02", "14:00-16:00"
        );

        mockMvc.perform(get("/api/reservations")
                        .header("Authorization", "Bearer " + jwtService.generateToken(USER_EMAIL)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].roomName").value("Salle Test"))
                .andExpect(jsonPath("$[0].roomCapacity").value(20))
                .andExpect(jsonPath("$[0].date").value("2026-12-01"))
                .andExpect(jsonPath("$[0].timeSlot").value("09:00-11:00"));
    }

    @Test
    void rejectsReservationListWithoutAuthentication() throws Exception {
        mockMvc.perform(get("/api/reservations"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void returnsOwnReservationDetailsById() throws Exception {
        mockMvc.perform(get("/api/reservations/" + reservationId)
                        .header("Authorization", "Bearer " + jwtService.generateToken(USER_EMAIL)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(reservationId))
                .andExpect(jsonPath("$.roomName").value("Salle Test"))
                .andExpect(jsonPath("$.roomCapacity").value(20))
                .andExpect(jsonPath("$.date").value("2026-12-01"))
                .andExpect(jsonPath("$.timeSlot").value("09:00-11:00"));
    }

    @Test
    void forbidsViewingAnotherUsersReservationById() throws Exception {
        mockMvc.perform(get("/api/reservations/" + reservationId)
                        .header("Authorization", "Bearer " + jwtService.generateToken(OTHER_EMAIL)))
                .andExpect(status().isForbidden());
    }

    @Test
    void returnsNotFoundWhenViewingNonExistentReservation() throws Exception {
        mockMvc.perform(get("/api/reservations/99999")
                        .header("Authorization", "Bearer " + jwtService.generateToken(USER_EMAIL)))
                .andExpect(status().isNotFound());
    }

    @Test
    void cancelsOwnReservationSuccessfully() throws Exception {
        mockMvc.perform(delete("/api/reservations/" + reservationId)
                        .header("Authorization", "Bearer " + jwtService.generateToken(USER_EMAIL)))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/reservations")
                        .header("Authorization", "Bearer " + jwtService.generateToken(USER_EMAIL)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void forbidsCancellingAnotherUsersReservation() throws Exception {
        mockMvc.perform(delete("/api/reservations/" + reservationId)
                        .header("Authorization", "Bearer " + jwtService.generateToken(OTHER_EMAIL)))
                .andExpect(status().isForbidden());
    }

    @Test
    void returnsNotFoundWhenCancellingNonExistentReservation() throws Exception {
        mockMvc.perform(delete("/api/reservations/99999")
                        .header("Authorization", "Bearer " + jwtService.generateToken(USER_EMAIL)))
                .andExpect(status().isNotFound());
    }

    @Test
    void rejectsCancelWithoutAuthentication() throws Exception {
        mockMvc.perform(delete("/api/reservations/" + reservationId))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void createsReservationForAuthenticatedUser() throws Exception {
        String date = LocalDate.now().plusDays(5).toString();
        String body = "{\"roomId\":" + roomId + ",\"date\":\"" + date + "\",\"timeSlot\":\"10:00-12:00\"}";

        mockMvc.perform(post("/api/reservations")
                        .header("Authorization", "Bearer " + jwtService.generateToken(USER_EMAIL))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.roomId").value(roomId))
                .andExpect(jsonPath("$.roomName").value("Salle Test"))
                .andExpect(jsonPath("$.roomCapacity").value(20))
                .andExpect(jsonPath("$.date").value(date))
                .andExpect(jsonPath("$.timeSlot").value("10:00-12:00"));

        mockMvc.perform(get("/api/reservations")
                        .header("Authorization", "Bearer " + jwtService.generateToken(USER_EMAIL)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2));
    }

    @Test
    void rejectsOverlappingReservationForSameRoom() throws Exception {
        String date = LocalDate.now().plusDays(6).toString();
        String first = "{\"roomId\":" + roomId + ",\"date\":\"" + date + "\",\"timeSlot\":\"10:00-12:00\"}";
        String overlapping = "{\"roomId\":" + roomId + ",\"date\":\"" + date + "\",\"timeSlot\":\"11:00-13:00\"}";

        mockMvc.perform(post("/api/reservations")
                        .header("Authorization", "Bearer " + jwtService.generateToken(USER_EMAIL))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(first))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/reservations")
                        .header("Authorization", "Bearer " + jwtService.generateToken(OTHER_EMAIL))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(overlapping))
                .andExpect(status().isConflict())
                .andExpect(content().string(containsString("déjà réservé")));
    }

    @Test
    void rejectsReservationInThePast() throws Exception {
        String body = "{\"roomId\":" + roomId + ",\"date\":\"2020-01-01\",\"timeSlot\":\"10:00-12:00\"}";

        mockMvc.perform(post("/api/reservations")
                        .header("Authorization", "Bearer " + jwtService.generateToken(USER_EMAIL))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isBadRequest())
                .andExpect(content().string(containsString("futur")));
    }

    @Test
    void rejectsReservationWithInvalidTimeSlot() throws Exception {
        String body = "{\"roomId\":" + roomId + ",\"date\":\""
                + LocalDate.now().plusDays(7) + "\",\"timeSlot\":\"10h-12h\"}";

        mockMvc.perform(post("/api/reservations")
                        .header("Authorization", "Bearer " + jwtService.generateToken(USER_EMAIL))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isBadRequest())
                .andExpect(content().string(containsString("Créneau horaire invalide")));
    }

    @Test
    void rejectsReservationForUnknownRoom() throws Exception {
        String body = "{\"roomId\":99999,\"date\":\""
                + LocalDate.now().plusDays(4) + "\",\"timeSlot\":\"10:00-12:00\"}";

        mockMvc.perform(post("/api/reservations")
                        .header("Authorization", "Bearer " + jwtService.generateToken(USER_EMAIL))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isNotFound())
                .andExpect(content().string(containsString("Salle introuvable")));
    }

    @Test
    void rejectsCreateWithoutAuthentication() throws Exception {
        String body = "{\"roomId\":" + roomId + ",\"date\":\""
                + LocalDate.now().plusDays(3) + "\",\"timeSlot\":\"10:00-12:00\"}";

        mockMvc.perform(post("/api/reservations")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void returnsBookedSlotsForRoomAndDate() throws Exception {
        String date = LocalDate.now().plusDays(8).toString();
        String body = "{\"roomId\":" + roomId + ",\"date\":\"" + date + "\",\"timeSlot\":\"10:00-12:00\"}";

        mockMvc.perform(post("/api/reservations")
                        .header("Authorization", "Bearer " + jwtService.generateToken(USER_EMAIL))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/api/rooms/" + roomId + "/availability")
                        .param("date", date)
                        .header("Authorization", "Bearer " + jwtService.generateToken(OTHER_EMAIL)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.roomId").value(roomId))
                .andExpect(jsonPath("$.date").value(date))
                .andExpect(jsonPath("$.bookedSlots.length()").value(1))
                .andExpect(jsonPath("$.bookedSlots[0]").value("10:00-12:00"));

        Long createdId = jdbcTemplate.queryForObject(
                "SELECT id FROM reservations WHERE room_id = ? AND CAST(date AS VARCHAR) = ?",
                Long.class, roomId, date
        );
        mockMvc.perform(get("/api/rooms/" + roomId + "/availability")
                        .param("date", date)
                        .param("excludeReservationId", String.valueOf(createdId))
                        .header("Authorization", "Bearer " + jwtService.generateToken(USER_EMAIL)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bookedSlots.length()").value(0));
    }

    @Test
    void updatesOwnReservationSuccessfully() throws Exception {
        String newDate = LocalDate.now().plusDays(9).toString();
        String body = "{\"roomId\":" + roomId + ",\"date\":\"" + newDate + "\",\"timeSlot\":\"14:00-16:00\"}";

        mockMvc.perform(put("/api/reservations/" + reservationId)
                        .header("Authorization", "Bearer " + jwtService.generateToken(USER_EMAIL))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(reservationId))
                .andExpect(jsonPath("$.roomName").value("Salle Test"))
                .andExpect(jsonPath("$.date").value(newDate))
                .andExpect(jsonPath("$.timeSlot").value("14:00-16:00"));

        mockMvc.perform(get("/api/reservations/" + reservationId)
                        .header("Authorization", "Bearer " + jwtService.generateToken(USER_EMAIL)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.date").value(newDate))
                .andExpect(jsonPath("$.timeSlot").value("14:00-16:00"));
    }

    @Test
    void rejectsUpdateConflictingWithAnotherReservation() throws Exception {
        String date = LocalDate.now().plusDays(10).toString();
        jdbcTemplate.update(
                "INSERT INTO reservations (user_email, room_id, date, time_slot) VALUES (?, ?, CAST(? AS DATE), ?)",
                OTHER_EMAIL, roomId, date, "10:00-12:00"
        );
        String body = "{\"roomId\":" + roomId + ",\"date\":\"" + date + "\",\"timeSlot\":\"11:00-13:00\"}";

        mockMvc.perform(put("/api/reservations/" + reservationId)
                        .header("Authorization", "Bearer " + jwtService.generateToken(USER_EMAIL))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isConflict())
                .andExpect(content().string(containsString("déjà réservé")));
    }

    @Test
    void forbidsUpdatingAnotherUsersReservation() throws Exception {
        String body = "{\"roomId\":" + roomId + ",\"date\":\"" + LocalDate.now().plusDays(9)
                + "\",\"timeSlot\":\"14:00-16:00\"}";

        mockMvc.perform(put("/api/reservations/" + reservationId)
                        .header("Authorization", "Bearer " + jwtService.generateToken(OTHER_EMAIL))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isForbidden());
    }

    @Test
    void rejectsUpdateWithPastDate() throws Exception {
        String body = "{\"roomId\":" + roomId + ",\"date\":\"2020-01-01\",\"timeSlot\":\"14:00-16:00\"}";

        mockMvc.perform(put("/api/reservations/" + reservationId)
                        .header("Authorization", "Bearer " + jwtService.generateToken(USER_EMAIL))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isBadRequest())
                .andExpect(content().string(containsString("futur")));
    }

    @Test
    void rejectsUpdateWithoutAuthentication() throws Exception {
        String body = "{\"roomId\":" + roomId + ",\"date\":\"" + LocalDate.now().plusDays(9)
                + "\",\"timeSlot\":\"14:00-16:00\"}";

        mockMvc.perform(put("/api/reservations/" + reservationId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void rejectsAvailabilityWithInvalidDate() throws Exception {
        mockMvc.perform(get("/api/rooms/" + roomId + "/availability")
                        .param("date", "demain")
                        .header("Authorization", "Bearer " + jwtService.generateToken(USER_EMAIL)))
                .andExpect(status().isBadRequest())
                .andExpect(content().string(containsString("Date invalide")));
    }

    @Test
    void returnsNotFoundForAvailabilityOfUnknownRoom() throws Exception {
        mockMvc.perform(get("/api/rooms/99999/availability")
                        .param("date", LocalDate.now().plusDays(2).toString())
                        .header("Authorization", "Bearer " + jwtService.generateToken(USER_EMAIL)))
                .andExpect(status().isNotFound())
                .andExpect(content().string(containsString("Salle introuvable")));
    }

    @Test
    void rejectsAvailabilityWithoutAuthentication() throws Exception {
        mockMvc.perform(get("/api/rooms/" + roomId + "/availability")
                        .param("date", LocalDate.now().plusDays(2).toString()))
                .andExpect(status().isUnauthorized());
    }
}

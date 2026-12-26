package com.example.demo.controller;

import com.example.demo.dto.CreateReservationRequest;
import com.example.demo.dto.ReservationResponse;
import com.example.demo.service.ReservationException;
import com.example.demo.service.ReservationService;
import java.security.Principal;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/reservations")
public class ReservationController {

    private final ReservationService reservationService;

    public ReservationController(ReservationService reservationService) {
        this.reservationService = reservationService;
    }

    /**
     * GET /api/reservations — retourne uniquement les réservations de l'utilisateur connecté.
     */
    @GetMapping
    public List<ReservationResponse> getMyReservations(Principal principal) {
        return reservationService.getReservationsForUser(principal.getName());
    }

    /**
     * GET /api/reservations/{id} — retourne les détails d'une réservation de l'utilisateur connecté.
     */
    @GetMapping("/{id}")
    public ReservationResponse getMyReservation(@PathVariable Long id, Principal principal) {
        return reservationService.getReservationForUser(id, principal.getName());
    }

    /**
     * POST /api/reservations — crée une réservation pour l'utilisateur connecté.
     */
    @PostMapping
    public ResponseEntity<?> createReservation(
            @RequestBody(required = false) CreateReservationRequest request,
            Principal principal
    ) {
        try {
            ReservationResponse created = reservationService.createReservation(principal.getName(), request);
            return ResponseEntity.status(HttpStatus.CREATED).body(created);
        } catch (ReservationException exception) {
            return ResponseEntity.status(exception.getStatus()).body(exception.getMessage());
        }
    }

    /**
     * PUT /api/reservations/{id} — modifie une réservation de l'utilisateur connecté
     * (salle, date ou créneau), avec les mêmes contrôles de conflit que la création.
     */
    @PutMapping("/{id}")
    public ResponseEntity<?> updateReservation(
            @PathVariable Long id,
            @RequestBody(required = false) CreateReservationRequest request,
            Principal principal
    ) {
        try {
            ReservationResponse updated =
                    reservationService.updateReservation(id, principal.getName(), request);
            return ResponseEntity.ok(updated);
        } catch (ReservationException exception) {
            return ResponseEntity.status(exception.getStatus()).body(exception.getMessage());
        }
    }

    /**
     * DELETE /api/reservations/{id} — annule une réservation appartenant à l'utilisateur connecté.
     */
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancelReservation(@PathVariable Long id, Principal principal) {
        reservationService.cancelReservation(id, principal.getName());
    }
}

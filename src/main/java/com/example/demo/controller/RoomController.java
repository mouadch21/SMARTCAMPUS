package com.example.demo.controller;

import com.example.demo.dto.RoomAvailabilityResponse;
import com.example.demo.entity.Room;
import com.example.demo.repository.RoomRepository;
import com.example.demo.service.ReservationException;
import com.example.demo.service.ReservationService;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/rooms")
public class RoomController {

    private final RoomRepository roomRepository;
    private final ReservationService reservationService;

    public RoomController(RoomRepository roomRepository, ReservationService reservationService) {
        this.roomRepository = roomRepository;
        this.reservationService = reservationService;
    }

    @GetMapping
    public List<Room> getAllRooms() {
        return roomRepository.findAll();
    }

    /**
     * GET /api/rooms/{roomId}/availability?date=AAAA-MM-JJ — creneaux deja reserves
     * pour cette salle a cette date, afin d'afficher les disponibilites avant de reserver.
     */
    @GetMapping("/{roomId}/availability")
    public ResponseEntity<?> getRoomAvailability(
            @PathVariable Long roomId,
            @RequestParam(required = false) String date,
            @RequestParam(required = false) Long excludeReservationId
    ) {
        try {
            RoomAvailabilityResponse availability =
                    reservationService.getRoomAvailability(roomId, date, excludeReservationId);
            return ResponseEntity.ok(availability);
        } catch (ReservationException exception) {
            return ResponseEntity.status(exception.getStatus()).body(exception.getMessage());
        }
    }
}

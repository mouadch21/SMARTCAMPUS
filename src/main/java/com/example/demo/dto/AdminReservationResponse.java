package com.example.demo.dto;

public record AdminReservationResponse(
        Long id,
        String ownerEmail,
        Long roomId,
        String roomName,
        String date,
        String timeSlot
) {
}

package com.example.demo.dto;

import java.util.List;

/** Creneaux deja reserves pour une salle a une date donnee. */
public record RoomAvailabilityResponse(Long roomId, String date, List<String> bookedSlots) {}

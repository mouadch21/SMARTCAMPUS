package com.example.demo.service;

import com.example.demo.dto.CreateReservationRequest;
import com.example.demo.dto.ReservationResponse;
import com.example.demo.dto.RoomAvailabilityResponse;
import com.example.demo.repository.ReservationRepository;
import com.example.demo.repository.ReservationRepository.ReservationWithOwner;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.regex.Pattern;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ReservationService {

    private static final Pattern TIME_SLOT_PATTERN =
            Pattern.compile("^([01]\\d|2[0-3]):([0-5]\\d)-([01]\\d|2[0-3]):([0-5]\\d)$");

    private final ReservationRepository reservationRepository;

    public ReservationService(ReservationRepository reservationRepository) {
        this.reservationRepository = reservationRepository;
    }

    public List<ReservationResponse> getReservationsForUser(String userEmail) {
        return reservationRepository.findByUserEmail(userEmail);
    }

    public ReservationResponse getReservationForUser(Long reservationId, String requestingEmail) {
        return requireOwnedReservation(reservationId, requestingEmail);
    }

    /** Creneaux deja reserves pour une salle a une date donnee (consultation avant reservation). */
    public RoomAvailabilityResponse getRoomAvailability(Long roomId, String rawDate) {
        return getRoomAvailability(roomId, rawDate, null);
    }

    /** Variante utilisee lors d'une modification : ignore la reservation en cours d'edition. */
    public RoomAvailabilityResponse getRoomAvailability(Long roomId, String rawDate, Long excludedReservationId) {
        String date = requireAnyDate(rawDate);
        if (!reservationRepository.roomExists(roomId)) {
            throw new ReservationException(HttpStatus.NOT_FOUND, "Salle introuvable.");
        }
        List<String> bookedSlots = (excludedReservationId == null
                ? reservationRepository.findTimeSlotsByRoomAndDate(roomId, date)
                : reservationRepository.findTimeSlotsByRoomAndDateExcluding(roomId, date, excludedReservationId))
                .stream()
                .map(slot -> slot == null ? "" : slot.trim())
                .filter(slot -> !slot.isEmpty())
                .distinct()
                .sorted()
                .toList();
        return new RoomAvailabilityResponse(roomId, date, bookedSlots);
    }

    @Transactional
    public ReservationResponse createReservation(String userEmail, CreateReservationRequest request) {
        if (request == null || request.roomId() == null) {
            throw new ReservationException(HttpStatus.BAD_REQUEST,
                    "La salle, la date et le créneau sont obligatoires.");
        }
        String date = requireDate(request.date());
        String timeSlot = requireTimeSlot(request.timeSlot());
        Long roomId = request.roomId();

        if (!reservationRepository.roomExists(roomId)) {
            throw new ReservationException(HttpStatus.NOT_FOUND, "Salle introuvable.");
        }
        if (hasConflict(roomId, date, timeSlot)) {
            throw new ReservationException(HttpStatus.CONFLICT,
                    "Ce créneau est déjà réservé pour cette salle. Choisissez un autre horaire.");
        }

        try {
            return reservationRepository.insert(userEmail, roomId, date, timeSlot);
        } catch (DuplicateKeyException exception) {
            throw new ReservationException(HttpStatus.CONFLICT,
                    "Ce créneau est déjà réservé pour cette salle. Choisissez un autre horaire.");
        }
    }

    @Transactional
    public ReservationResponse updateReservation(
            Long reservationId,
            String requestingEmail,
            CreateReservationRequest request
    ) {
        ReservationResponse existing = requireOwnedReservation(reservationId, requestingEmail);
        if (request == null || request.roomId() == null) {
            throw new ReservationException(HttpStatus.BAD_REQUEST,
                    "La salle, la date et le créneau sont obligatoires.");
        }
        String date = requireDate(request.date());
        String timeSlot = requireTimeSlot(request.timeSlot());
        Long roomId = request.roomId();

        if (!reservationRepository.roomExists(roomId)) {
            throw new ReservationException(HttpStatus.NOT_FOUND, "Salle introuvable.");
        }
        if (hasConflict(roomId, date, timeSlot, reservationId)) {
            throw new ReservationException(HttpStatus.CONFLICT,
                    "Ce créneau est déjà réservé pour cette salle. Choisissez un autre horaire.");
        }
        if (existing.getRoomId().equals(roomId)
                && existing.getDate().equals(date)
                && existing.getTimeSlot().equals(timeSlot)) {
            return existing;
        }
        try {
            return reservationRepository.update(reservationId, roomId, date, timeSlot);
        } catch (DuplicateKeyException exception) {
            throw new ReservationException(HttpStatus.CONFLICT,
                    "Ce créneau est déjà réservé pour cette salle. Choisissez un autre horaire.");
        }
    }

    @Transactional
    public void cancelReservation(Long reservationId, String requestingEmail) {
        requireOwnedReservation(reservationId, requestingEmail);
        reservationRepository.deleteById(reservationId);
    }

    private boolean hasConflict(Long roomId, String date, String timeSlot) {
        return hasConflict(roomId, date, timeSlot, null);
    }

    private boolean hasConflict(Long roomId, String date, String timeSlot, Long excludedReservationId) {
        int[] requested = toMinutes(timeSlot);
        List<String> existingSlots = excludedReservationId == null
                ? reservationRepository.findTimeSlotsByRoomAndDate(roomId, date)
                : reservationRepository.findTimeSlotsByRoomAndDateExcluding(roomId, date, excludedReservationId);
        for (String existing : existingSlots) {
            String candidate = existing == null ? "" : existing.trim();
            if (!TIME_SLOT_PATTERN.matcher(candidate).matches()) {
                continue;
            }
            int[] other = toMinutes(candidate);
            if (requested[0] < other[1] && other[0] < requested[1]) {
                return true;
            }
        }
        return false;
    }

    private static String requireDate(String raw) {
        LocalDate date = LocalDate.parse(requireAnyDate(raw));
        if (date.isBefore(LocalDate.now())) {
            throw new ReservationException(HttpStatus.BAD_REQUEST,
                    "La date doit être aujourd'hui ou dans le futur.");
        }
        return date.toString();
    }

    private static String requireAnyDate(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new ReservationException(HttpStatus.BAD_REQUEST,
                    "La date est obligatoire (format AAAA-MM-JJ).");
        }
        try {
            return LocalDate.parse(raw.trim()).toString();
        } catch (DateTimeParseException exception) {
            throw new ReservationException(HttpStatus.BAD_REQUEST,
                    "Date invalide : utilisez le format AAAA-MM-JJ.");
        }
    }

    private static String requireTimeSlot(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new ReservationException(HttpStatus.BAD_REQUEST,
                    "Le créneau horaire est obligatoire (format HH:mm-HH:mm).");
        }
        String slot = raw.trim();
        if (!TIME_SLOT_PATTERN.matcher(slot).matches()) {
            throw new ReservationException(HttpStatus.BAD_REQUEST,
                    "Créneau horaire invalide : utilisez le format HH:mm-HH:mm (ex. 10:00-12:00).");
        }
        int[] minutes = toMinutes(slot);
        if (minutes[0] >= minutes[1]) {
            throw new ReservationException(HttpStatus.BAD_REQUEST,
                    "Le créneau doit se terminer après son début.");
        }
        return slot;
    }

    private static int[] toMinutes(String slot) {
        String[] parts = slot.split("-");
        return new int[] {toMinutesOfDay(parts[0]), toMinutesOfDay(parts[1])};
    }

    private static int toMinutesOfDay(String time) {
        String[] hourMinute = time.split(":");
        return Integer.parseInt(hourMinute[0]) * 60 + Integer.parseInt(hourMinute[1]);
    }

    private ReservationResponse requireOwnedReservation(Long reservationId, String requestingEmail) {
        ReservationWithOwner entry = reservationRepository.findById(reservationId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Réservation introuvable."));

        if (!entry.ownerEmail().equalsIgnoreCase(requestingEmail)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Vous n'êtes pas autorisé à accéder à cette réservation.");
        }

        return entry.reservation();
    }
}

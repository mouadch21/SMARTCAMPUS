package com.example.demo.service;

import com.example.demo.dto.AdminReservationResponse;
import com.example.demo.dto.AdminUserResponse;
import com.example.demo.dto.RoomRequest;
import com.example.demo.entity.Room;
import com.example.demo.entity.User;
import com.example.demo.repository.ReservationRepository;
import com.example.demo.repository.RoomRepository;
import com.example.demo.repository.UserRepository;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Operations reservees aux administrateurs : comptes, salles et reservations. */
@Service
public class AdminService {

    private final UserRepository userRepository;
    private final RoomRepository roomRepository;
    private final ReservationRepository reservationRepository;

    public AdminService(
            UserRepository userRepository,
            RoomRepository roomRepository,
            ReservationRepository reservationRepository
    ) {
        this.userRepository = userRepository;
        this.roomRepository = roomRepository;
        this.reservationRepository = reservationRepository;
    }

    public List<AdminUserResponse> listUsers() {
        LocalDateTime now = LocalDateTime.now();
        return userRepository.findAll().stream()
                .map(user -> toResponse(user, now))
                .toList();
    }

    @Transactional
    public AdminUserResponse unlockUser(Long id) {
        User user = requireUser(id);
        userRepository.unlock(id);
        user.setLocked(false);
        user.setLockedUntil(null);
        user.setFailedLoginAttempts(0);
        return toResponse(user, LocalDateTime.now());
    }

    @Transactional
    public AdminUserResponse setUserActive(Long id, boolean active, String requestingEmail) {
        User user = requireUser(id);
        if (!active && requestingEmail != null && user.getEmail().equalsIgnoreCase(requestingEmail)) {
            throw new AdminException(HttpStatus.BAD_REQUEST,
                    "Vous ne pouvez pas désactiver votre propre compte.");
        }
        userRepository.updateActive(id, active);
        user.setActive(active);
        return toResponse(user, LocalDateTime.now());
    }

    public List<AdminReservationResponse> listReservations() {
        return reservationRepository.findAllWithOwner().stream()
                .map(entry -> new AdminReservationResponse(
                        entry.reservation().getId(),
                        entry.ownerEmail(),
                        entry.reservation().getRoomId(),
                        entry.reservation().getRoomName(),
                        entry.reservation().getDate(),
                        entry.reservation().getTimeSlot()
                ))
                .toList();
    }

    @Transactional
    public Room createRoom(RoomRequest request) {
        RoomInput input = validateRoom(request);
        if (roomRepository.existsByNameIgnoreCase(input.name())) {
            throw new AdminException(HttpStatus.CONFLICT, "Une salle avec ce nom existe déjà.");
        }
        try {
            return roomRepository.insert(input.name(), input.capacity(), input.equipment());
        } catch (DuplicateKeyException exception) {
            throw new AdminException(HttpStatus.CONFLICT, "Une salle avec ce nom existe déjà.");
        }
    }

    @Transactional
    public Room updateRoom(Long id, RoomRequest request) {
        if (roomRepository.findById(id).isEmpty()) {
            throw new AdminException(HttpStatus.NOT_FOUND, "Salle introuvable.");
        }
        RoomInput input = validateRoom(request);
        if (roomRepository.existsByNameIgnoreCaseExcluding(input.name(), id)) {
            throw new AdminException(HttpStatus.CONFLICT, "Une salle avec ce nom existe déjà.");
        }
        try {
            roomRepository.update(id, input.name(), input.capacity(), input.equipment());
        } catch (DuplicateKeyException exception) {
            throw new AdminException(HttpStatus.CONFLICT, "Une salle avec ce nom existe déjà.");
        }
        return roomRepository.findById(id)
                .orElseThrow(() -> new AdminException(HttpStatus.NOT_FOUND, "Salle introuvable."));
    }

    @Transactional
    public void deleteRoom(Long id) {
        if (roomRepository.findById(id).isEmpty()) {
            throw new AdminException(HttpStatus.NOT_FOUND, "Salle introuvable.");
        }
        if (reservationRepository.countByRoomId(id) > 0) {
            throw new AdminException(HttpStatus.CONFLICT,
                    "Impossible de supprimer cette salle : des réservations existent.");
        }
        roomRepository.deleteById(id);
    }

    private User requireUser(Long id) {
        return userRepository.findById(id)
                .orElseThrow(() -> new AdminException(HttpStatus.NOT_FOUND, "Utilisateur introuvable."));
    }

    private AdminUserResponse toResponse(User user, LocalDateTime now) {
        boolean effectiveLocked = user.isLocked()
                && (user.getLockedUntil() == null || user.getLockedUntil().isAfter(now));
        return new AdminUserResponse(
                user.getId(),
                user.getEmail(),
                user.getRole(),
                user.isActive(),
                effectiveLocked,
                user.getLockedUntil() == null ? null : user.getLockedUntil().toString(),
                user.getFailedLoginAttempts()
        );
    }

    private record RoomInput(String name, int capacity, List<String> equipment) {}

    private RoomInput validateRoom(RoomRequest request) {
        if (request == null) {
            throw new AdminException(HttpStatus.BAD_REQUEST,
                    "Les informations de la salle sont obligatoires.");
        }
        String name = request.name() == null ? "" : request.name().trim();
        if (name.isEmpty()) {
            throw new AdminException(HttpStatus.BAD_REQUEST, "Le nom de la salle est obligatoire.");
        }
        if (name.length() > 150) {
            throw new AdminException(HttpStatus.BAD_REQUEST,
                    "Le nom de la salle est trop long (150 caractères maximum).");
        }
        if (request.capacity() == null || request.capacity() <= 0 || request.capacity() > 10000) {
            throw new AdminException(HttpStatus.BAD_REQUEST,
                    "La capacité doit être un nombre entre 1 et 10000.");
        }

        List<String> equipment = new ArrayList<>();
        if (request.equipment() != null) {
            Set<String> seen = new HashSet<>();
            for (String raw : request.equipment()) {
                if (raw == null) {
                    continue;
                }
                String item = raw.trim();
                if (item.isEmpty()) {
                    continue;
                }
                if (item.length() > 100) {
                    throw new AdminException(HttpStatus.BAD_REQUEST,
                            "Un équipement dépasse 100 caractères.");
                }
                if (seen.add(item.toLowerCase(Locale.ROOT))) {
                    equipment.add(item);
                }
            }
        }
        if (equipment.size() > 20) {
            throw new AdminException(HttpStatus.BAD_REQUEST,
                    "20 équipements maximum par salle.");
        }
        return new RoomInput(name, request.capacity(), equipment);
    }
}

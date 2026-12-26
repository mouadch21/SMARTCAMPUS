package com.example.demo.controller;

import com.example.demo.dto.AdminReservationResponse;
import com.example.demo.dto.AdminUserResponse;
import com.example.demo.dto.RoomRequest;
import com.example.demo.entity.Room;
import com.example.demo.service.AdminService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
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
@RequestMapping("/api/admin")
@Tag(name = "Administration", description = "Gestion des comptes, salles et réservations (ADMIN)")
public class AdminController {

    private final AdminService adminService;

    public AdminController(AdminService adminService) {
        this.adminService = adminService;
    }

    @GetMapping("/users")
    @Operation(summary = "Lister tous les comptes utilisateurs")
    public List<AdminUserResponse> listUsers() {
        return adminService.listUsers();
    }

    @PostMapping("/users/{id}/unlock")
    @Operation(summary = "Débloquer un compte verrouillé")
    public AdminUserResponse unlockUser(@PathVariable Long id) {
        return adminService.unlockUser(id);
    }

    @PostMapping("/users/{id}/activate")
    @Operation(summary = "Réactiver un compte désactivé")
    public AdminUserResponse activateUser(@PathVariable Long id) {
        return adminService.setUserActive(id, true, null);
    }

    @PostMapping("/users/{id}/deactivate")
    @Operation(summary = "Désactiver un compte utilisateur")
    public AdminUserResponse deactivateUser(@PathVariable Long id, Principal principal) {
        return adminService.setUserActive(id, false, principal.getName());
    }

    @GetMapping("/reservations")
    @Operation(summary = "Lister toutes les réservations avec leur propriétaire")
    public List<AdminReservationResponse> listReservations() {
        return adminService.listReservations();
    }

    @PostMapping("/rooms")
    @Operation(summary = "Créer une salle")
    public ResponseEntity<Room> createRoom(@RequestBody(required = false) RoomRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(adminService.createRoom(request));
    }

    @PutMapping("/rooms/{id}")
    @Operation(summary = "Modifier une salle")
    public Room updateRoom(@PathVariable Long id, @RequestBody(required = false) RoomRequest request) {
        return adminService.updateRoom(id, request);
    }

    @DeleteMapping("/rooms/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Supprimer une salle sans réservation")
    public void deleteRoom(@PathVariable Long id) {
        adminService.deleteRoom(id);
    }
}

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { AuthProvider } from "../auth/AuthContext";
import {
  createRoom,
  deleteRoom,
  listAdminReservations,
  listAdminUsers,
  listRooms,
  setUserActive,
  unlockUser,
  updateRoom,
  type AdminReservation,
  type AdminUser,
  type Room,
} from "../api/client";

vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/client")>();
  return {
    ...actual,
    listAdminUsers: vi.fn(),
    listAdminReservations: vi.fn(),
    listRooms: vi.fn(),
    unlockUser: vi.fn(),
    setUserActive: vi.fn(),
    createRoom: vi.fn(),
    updateRoom: vi.fn(),
    deleteRoom: vi.fn(),
  };
});

function jwt(exp: number, sub: string, role: string) {
  const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=/g, "");
  return `${encode({ alg: "HS256" })}.${encode({ sub, exp, role })}.sig`;
}

function mount(role = "ADMIN", email = "admin@smartcampus.ma") {
  sessionStorage.setItem(
    "smartcampus.token",
    jwt(Math.floor(Date.now() / 1000) + 3600, email, role),
  );
  return render(
    <MemoryRouter initialEntries={["/admin"]}>
      <AuthProvider><App /></AuthProvider>
    </MemoryRouter>,
  );
}

const adminUser: AdminUser = {
  id: 1,
  email: "admin@smartcampus.ma",
  role: "ADMIN",
  active: true,
  locked: false,
  lockedUntil: null,
  failedLoginAttempts: 0,
};
const studentUser: AdminUser = {
  id: 2,
  email: "etudiant@smartcampus.ma",
  role: "USER",
  active: true,
  locked: false,
  lockedUntil: null,
  failedLoginAttempts: 0,
};
const lockedUser: AdminUser = {
  id: 3,
  email: "bloque@smartcampus.ma",
  role: "USER",
  active: true,
  locked: true,
  lockedUntil: "2026-12-26T14:00:00",
  failedLoginAttempts: 3,
};

const initialRooms: Room[] = [
  { id: 1, name: "Amphi A", capacity: 150, equipment: ["Projecteur", "Wi-Fi"] },
  { id: 2, name: "Salle Libre", capacity: 20, equipment: [] },
];

const reservations: AdminReservation[] = [
  {
    id: 5,
    ownerEmail: "etudiant@smartcampus.ma",
    roomId: 1,
    roomName: "Amphi A",
    date: "2026-12-27",
    timeSlot: "10:00-12:00",
  },
];

beforeEach(() => {
  sessionStorage.clear();
  vi.mocked(listAdminUsers).mockReset().mockResolvedValue([adminUser, studentUser, lockedUser]);
  vi.mocked(listRooms).mockReset().mockResolvedValue(initialRooms);
  vi.mocked(listAdminReservations).mockReset().mockResolvedValue(reservations);
  vi.mocked(unlockUser).mockReset();
  vi.mocked(setUserActive).mockReset();
  vi.mocked(createRoom).mockReset();
  vi.mocked(updateRoom).mockReset();
  vi.mocked(deleteRoom).mockReset();
});

describe("espace admin", () => {
  it("redirige un utilisateur non admin vers l'accueil", async () => {
    mount("USER", "etudiant@smartcampus.ma");
    await waitFor(() => expect(screen.getByText("Bonjour, Etudiant")).toBeInTheDocument());
    expect(screen.queryByRole("tab", { name: "Utilisateurs" })).not.toBeInTheDocument();
  });

  it("affiche l'espace admin et la liste des utilisateurs", async () => {
    mount();
    expect(await screen.findByRole("heading", { name: "Espace admin" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Espace admin" })).toBeInTheDocument();
    const row = (await screen.findByText("bloque@smartcampus.ma")).closest("tr")!;
    expect(within(row).getByText("Verrouillé")).toBeInTheDocument();
    expect(within(row).getByText("3 tentatives échouées")).toBeInTheDocument();
  });

  it("débloque un compte verrouillé", async () => {
    vi.mocked(unlockUser).mockResolvedValue({
      ...lockedUser,
      locked: false,
      lockedUntil: null,
      failedLoginAttempts: 0,
    });
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole("button", {
      name: "Débloquer le compte bloque@smartcampus.ma",
    }));
    await waitFor(() => expect(unlockUser).toHaveBeenCalledWith(expect.any(String), 3));
    expect(await screen.findByText("Compte bloque@smartcampus.ma débloqué.")).toBeInTheDocument();
    expect(screen.queryByText("Verrouillé")).not.toBeInTheDocument();
  });

  it("désactive puis réactive un compte", async () => {
    vi.mocked(setUserActive)
      .mockResolvedValueOnce({ ...studentUser, active: false })
      .mockResolvedValueOnce(studentUser);
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole("button", {
      name: "Désactiver le compte etudiant@smartcampus.ma",
    }));
    await waitFor(() => expect(setUserActive).toHaveBeenCalledWith(expect.any(String), 2, false));
    expect(await screen.findByText("Compte etudiant@smartcampus.ma désactivé.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", {
      name: "Activer le compte etudiant@smartcampus.ma",
    }));
    await waitFor(() => expect(setUserActive).toHaveBeenCalledWith(expect.any(String), 2, true));
    expect(await screen.findByText("Compte etudiant@smartcampus.ma activé.")).toBeInTheDocument();
  });

  it("n'affiche pas le bouton de désactivation de son propre compte", async () => {
    mount();
    expect(await screen.findByText("admin@smartcampus.ma")).toBeInTheDocument();
    expect(screen.queryByRole("button", {
      name: "Désactiver le compte admin@smartcampus.ma",
    })).not.toBeInTheDocument();
  });

  it("ajoute une salle avec ses équipements", async () => {
    vi.mocked(createRoom).mockResolvedValue({
      id: 9,
      name: "Salle Z",
      capacity: 12,
      equipment: ["Projecteur", "Wi-Fi"],
    });
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole("tab", { name: "Salles" }));
    await user.click(screen.getByRole("button", { name: "Ajouter une salle" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.type(screen.getByLabelText("Nom de la salle"), "Salle Z");
    await user.type(screen.getByLabelText("Capacité"), "12");
    await user.type(screen.getByLabelText("Équipements"), "Projecteur, Wi-Fi");
    await user.click(screen.getByRole("button", { name: "Créer la salle" }));

    await waitFor(() => expect(createRoom).toHaveBeenCalledWith(expect.any(String), {
      name: "Salle Z",
      capacity: 12,
      equipment: ["Projecteur", "Wi-Fi"],
    }));
    expect(await screen.findByText("Salle Salle Z créée.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Salle Z" })).toBeInTheDocument();
  });

  it("modifie une salle existante", async () => {
    vi.mocked(updateRoom).mockResolvedValue({
      id: 1,
      name: "Amphi B",
      capacity: 120,
      equipment: ["Projecteur"],
    });
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole("tab", { name: "Salles" }));
    await user.click(await screen.findByRole("button", { name: "Modifier Amphi A" }));

    const nameInput = screen.getByLabelText("Nom de la salle");
    await user.clear(nameInput);
    await user.type(nameInput, "Amphi B");
    const capacityInput = screen.getByLabelText("Capacité");
    await user.clear(capacityInput);
    await user.type(capacityInput, "120");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    await waitFor(() => expect(updateRoom).toHaveBeenCalledWith(expect.any(String), 1, {
      name: "Amphi B",
      capacity: 120,
      equipment: ["Projecteur", "Wi-Fi"],
    }));
    expect(await screen.findByText("Salle Amphi B modifiée.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Amphi B" })).toBeInTheDocument();
  });

  it("supprime une salle après confirmation", async () => {
    vi.mocked(deleteRoom).mockResolvedValue();
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole("tab", { name: "Salles" }));
    await user.click(await screen.findByRole("button", { name: "Supprimer Salle Libre" }));
    await user.click(screen.getByRole("button", { name: "Confirmer la suppression" }));

    await waitFor(() => expect(deleteRoom).toHaveBeenCalledWith(expect.any(String), 2));
    expect(await screen.findByText("Salle Salle Libre supprimée.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Salle Libre" })).not.toBeInTheDocument();
  });

  it("affiche toutes les réservations avec leur propriétaire", async () => {
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole("tab", { name: "Réservations" }));
    expect(await screen.findByText("etudiant@smartcampus.ma")).toBeInTheDocument();
    expect(screen.getByText("Amphi A")).toBeInTheDocument();
    expect(screen.getByText("10:00-12:00")).toBeInTheDocument();
  });
});

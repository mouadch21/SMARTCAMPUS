import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { AuthProvider } from "../auth/AuthContext";
import {
  cancelReservation,
  getRoomAvailability,
  listMyReservations,
  listRooms,
  updateReservation,
  type Reservation,
  type Room,
} from "../api/client";

vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/client")>();
  return {
    ...actual,
    listMyReservations: vi.fn(),
    listRooms: vi.fn(),
    cancelReservation: vi.fn(),
    updateReservation: vi.fn(),
    getRoomAvailability: vi.fn(),
  };
});

const reservations: Reservation[] = [
  { id: 1, roomId: 1, roomName: "Amphi A", roomCapacity: 150, date: "2026-12-01", timeSlot: "08:30-10:30" },
  { id: 2, roomId: 2, roomName: "Salle Informatique B1", roomCapacity: 30, date: "2026-12-02", timeSlot: "14:00-16:00" },
];

const rooms: Room[] = [
  { id: 1, name: "Amphi A", capacity: 150, equipment: ["Projecteur"] },
  { id: 2, name: "Salle Informatique B1", capacity: 30, equipment: ["Ordinateurs"] },
  { id: 3, name: "Labo Réseau C2", capacity: 25, equipment: ["Équipement réseau"] },
];

function jwt(exp: number, sub: string) {
  const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=/g, "");
  return `${encode({ alg: "HS256" })}.${encode({ sub, exp })}.sig`;
}

function mount(path = "/reservations") {
  sessionStorage.setItem(
    "smartcampus.token",
    jwt(Math.floor(Date.now() / 1000) + 3600, "etudiant@smartcampus.ma"),
  );
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider><App /></AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  sessionStorage.clear();
  vi.mocked(listMyReservations).mockResolvedValue(reservations);
  vi.mocked(cancelReservation).mockResolvedValue(undefined);
  vi.mocked(listRooms).mockReset();
  vi.mocked(listRooms).mockResolvedValue(rooms);
  vi.mocked(updateReservation).mockReset();
  vi.mocked(getRoomAvailability).mockReset();
  vi.mocked(getRoomAvailability).mockResolvedValue({
    roomId: 1,
    date: "2026-12-01",
    bookedSlots: [],
  });
});

describe("consultation des réservations (US-4)", () => {
  it("affiche les réservations et leurs détails pour l'utilisateur connecté", async () => {
    mount();

    expect(await screen.findByRole("heading", { name: "Amphi A" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Salle Informatique B1" })).toBeInTheDocument();
    expect(screen.getByText("08:30-10:30")).toBeInTheDocument();
    expect(screen.getByText("150 places")).toBeInTheDocument();
    expect(screen.getByText(/1 décembre 2026/i)).toBeInTheDocument();
    expect(listMyReservations).toHaveBeenCalledWith(expect.any(String));
  });

  it("affiche un message quand aucune réservation n'existe", async () => {
    vi.mocked(listMyReservations).mockResolvedValue([]);
    mount();

    expect(await screen.findByText("Aucune réservation")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Consulter les salles" })).toHaveAttribute("href", "/salles");
  });

  it("affiche une erreur si le chargement échoue", async () => {
    vi.mocked(listMyReservations).mockRejectedValue(new Error("réseau"));
    mount();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Impossible de charger vos réservations.",
    );
  });
});

describe("annulation d'une réservation avec confirmation (US-4)", () => {
  it("demande une confirmation avant d'annuler", async () => {
    const user = userEvent.setup();
    mount();

    await screen.findByRole("heading", { name: "Amphi A" });
    const card = screen.getAllByRole("article")[0];

    await user.click(within(card).getByRole("button", { name: "Annuler la réservation" }));

    expect(within(card).getByRole("alertdialog")).toBeInTheDocument();
    expect(within(card).getByRole("button", { name: /confirmer/i })).toBeInTheDocument();
    expect(within(card).getByRole("button", { name: "Retour" })).toBeInTheDocument();
  });

  it("retire la carte après confirmation de l'annulation", async () => {
    const user = userEvent.setup();
    mount();

    await screen.findByRole("heading", { name: "Amphi A" });
    const card = screen.getAllByRole("article")[0];

    await user.click(within(card).getByRole("button", { name: "Annuler la réservation" }));
    await user.click(within(card).getByRole("button", { name: /confirmer/i }));

    expect(cancelReservation).toHaveBeenCalledWith(expect.any(String), 1);
    expect(screen.queryByRole("heading", { name: "Amphi A" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Salle Informatique B1" })).toBeInTheDocument();
  });

  it("annule la confirmation en cliquant sur Retour", async () => {
    const user = userEvent.setup();
    mount();

    await screen.findByRole("heading", { name: "Amphi A" });
    const card = screen.getAllByRole("article")[0];

    await user.click(within(card).getByRole("button", { name: "Annuler la réservation" }));
    await user.click(within(card).getByRole("button", { name: "Retour" }));

    expect(cancelReservation).not.toHaveBeenCalled();
    expect(within(card).getByRole("button", { name: "Annuler la réservation" })).toBeInTheDocument();
  });

  it("affiche une erreur si l'annulation échoue", async () => {
    const { ApiError } = await import("../api/client");
    vi.mocked(cancelReservation).mockRejectedValue(new ApiError(500, "Erreur serveur."));
    const user = userEvent.setup();
    mount();

    await screen.findByRole("heading", { name: "Amphi A" });
    const card = screen.getAllByRole("article")[0];

    await user.click(within(card).getByRole("button", { name: "Annuler la réservation" }));
    await user.click(within(card).getByRole("button", { name: /confirmer/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Erreur serveur.");
    expect(screen.getByRole("heading", { name: "Amphi A" })).toBeInTheDocument();
  });
});

describe("modification d'une réservation", () => {
  beforeEach(() => vi.setSystemTime(new Date("2026-12-01T07:00:00")));
  afterEach(() => vi.useRealTimers());

  it("modifie le créneau d'une réservation à venir", async () => {
    vi.mocked(updateReservation).mockImplementation(async (_token, id, input) => ({
      id,
      roomId: input.roomId,
      roomName: "Amphi A",
      roomCapacity: 150,
      date: input.date,
      timeSlot: input.timeSlot,
    }));
    const user = userEvent.setup();
    mount();

    await screen.findByRole("heading", { name: "Amphi A" });
    const card = screen.getAllByRole("article")[0];
    await user.click(within(card).getByRole("button", { name: "Modifier la réservation" }));

    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByText("Modifier la réservation")).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Créneau horaire"), "14:00-16:00");
    await user.click(screen.getByRole("button", { name: "Enregistrer les modifications" }));

    await waitFor(() => expect(updateReservation).toHaveBeenCalledWith(
      expect.any(String),
      1,
      expect.objectContaining({ roomId: 1, timeSlot: "14:00-16:00" }),
    ));
    expect(await screen.findByText("Réservation modifiée avec succès.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(within(card).getByText("14:00-16:00")).toBeInTheDocument();
  });

  it("permet de changer la salle d'une réservation à venir", async () => {
    vi.mocked(updateReservation).mockImplementation(async (_token, id, input) => {
      const target = rooms.find((room) => room.id === input.roomId)!;
      return {
        id,
        roomId: target.id,
        roomName: target.name,
        roomCapacity: target.capacity,
        date: input.date,
        timeSlot: input.timeSlot,
      };
    });
    const user = userEvent.setup();
    mount();

    await screen.findByRole("heading", { name: "Amphi A" });
    const card = screen.getAllByRole("article")[0];
    await user.click(within(card).getByRole("button", { name: "Modifier la réservation" }));

    const dialog = screen.getByRole("dialog");
    const roomSelect = await within(dialog).findByLabelText("Salle");
    expect(within(roomSelect).getByRole("option", { name: "Labo Réseau C2" })).toBeInTheDocument();
    await user.selectOptions(roomSelect, "3");

    await waitFor(() => expect(getRoomAvailability).toHaveBeenCalledWith(
      expect.any(String),
      3,
      reservations[0].date,
      1,
    ));
    expect(within(dialog).getByRole("heading", { name: "Labo Réseau C2" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Enregistrer les modifications" }));

    await waitFor(() => expect(updateReservation).toHaveBeenCalledWith(
      expect.any(String),
      1,
      expect.objectContaining({ roomId: 3 }),
    ));
    expect(await screen.findByText("Réservation modifiée avec succès.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(within(card).getByRole("heading", { name: "Labo Réseau C2" })).toBeInTheDocument();
  });
});

describe("Prochaines réservations du tableau de bord", () => {
  beforeEach(() => vi.setSystemTime(new Date("2026-12-01T11:00:00")));
  afterEach(() => vi.useRealTimers());

  it("affiche les créneaux futurs par date puis par heure et ouvre les détails", async () => {
    const user = userEvent.setup();
    vi.mocked(listMyReservations).mockResolvedValue([
      reservations[1],
      reservations[0],
      { ...reservations[0], id: 3, roomName: "Studio", timeSlot: "16:00-18:00" },
      { ...reservations[0], id: 4, roomName: "Atelier", timeSlot: "12:00-14:00" },
      { ...reservations[0], id: 5, roomName: "Archive", date: "2026-11-30" },
    ]);
    mount("/");
    const agenda = await screen.findByRole("list");
    const rows = within(agenda).getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent("Atelier");
    expect(rows[0]).toHaveTextContent("1 décembre 2026");
    expect(rows[0]).toHaveTextContent("12:00-14:00");
    expect(rows[1]).toHaveTextContent("Studio");
    expect(rows[2]).toHaveTextContent("Salle Informatique B1");
    await user.click(within(rows[0]).getByText("Voir les détails"));
    expect(within(rows[0]).getByText("Réservation n° 4")).toBeVisible();
    expect(within(rows[0]).getByText(/150 places/)).toBeVisible();
  });

  it("indique quand aucune réservation ne reste à venir", async () => {
    vi.mocked(listMyReservations).mockResolvedValue([]);
    mount("/");
    expect(await screen.findByText(/aucune réservation à venir/i)).toBeVisible();
  });

  it("distingue une erreur de chargement d’un planning vide", async () => {
    vi.mocked(listMyReservations).mockRejectedValue(new Error());
    mount("/");
    expect(await screen.findByRole("alert")).toHaveTextContent("Impossible de charger");
    expect(screen.queryByText(/aucune réservation à venir/i)).toBeNull();
  });
});

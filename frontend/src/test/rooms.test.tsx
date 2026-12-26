import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { AuthProvider } from "../auth/AuthContext";
import { createReservation, getRoomAvailability, listRooms, type Room } from "../api/client";

vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/client")>();
  return { ...actual, listRooms: vi.fn(), createReservation: vi.fn(), getRoomAvailability: vi.fn() };
});

const rooms: Room[] = [
  { id: 1, name: "Amphi A", capacity: 150, equipment: ["Projecteur", "Wi-Fi"] },
  { id: 2, name: "Salle Informatique B1", capacity: 30, equipment: ["Ordinateurs", "Projecteur"] },
  { id: 3, name: "Labo Réseau C2", capacity: 25, equipment: ["Équipement réseau", "Tableau blanc"] },
];

function jwt(exp: number, sub: string) {
  const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=/g, "");
  return `${encode({ alg: "HS256" })}.${encode({ sub, exp })}.sig`;
}

function mount(path = "/salles") {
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
  vi.mocked(listRooms).mockResolvedValue(rooms);
  vi.mocked(createReservation).mockReset();
  vi.mocked(getRoomAvailability).mockReset();
  vi.mocked(getRoomAvailability).mockResolvedValue({
    roomId: 1,
    date: "2026-12-27",
    bookedSlots: [],
  });
});

describe("consultation des salles", () => {
  it("affiche les salles, leur capacité et leurs équipements", async () => {
    mount();

    expect(await screen.findByRole("heading", { name: "Amphi A" })).toBeInTheDocument();
    expect(screen.getByText("150 places")).toBeInTheDocument();
    expect(screen.getAllByText("Wi-Fi")).toHaveLength(2);
    expect(listRooms).toHaveBeenCalledWith(expect.any(String));
  });

  it("recherche par nom et filtre par capacité et équipements", async () => {
    const user = userEvent.setup();
    mount();

    const search = await screen.findByRole("searchbox", { name: "Rechercher une salle" });
    await user.type(search, "informatique");
    expect(screen.getByRole("heading", { name: "Salle Informatique B1" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Amphi A" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Effacer les filtres" }));
    await user.type(screen.getByLabelText("Capacité minimale"), "100");
    expect(screen.getByRole("heading", { name: "Amphi A" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Salle Informatique B1" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Effacer les filtres" }));
    await user.click(screen.getByRole("checkbox", { name: "Tableau blanc" }));
    expect(screen.getByRole("heading", { name: "Labo Réseau C2" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Amphi A" })).not.toBeInTheDocument();
  });

  it("indique quand aucun résultat ne correspond aux filtres", async () => {
    const user = userEvent.setup();
    mount();

    await user.type(
      await screen.findByRole("searchbox", { name: "Rechercher une salle" }),
      "introuvable",
    );
    expect(screen.getByText("Modifiez votre recherche ou vos filtres.")).toBeInTheDocument();
  });

  it("affiche une erreur si le chargement échoue", async () => {
    vi.mocked(listRooms).mockRejectedValue(new Error("Serveur indisponible"));
    mount();

    expect(await screen.findByRole("alert")).toHaveTextContent("Impossible de charger les salles.");
  });
});

describe("réservation d'une salle", () => {
  it("crée une réservation depuis la carte d'une salle", async () => {
    vi.mocked(createReservation).mockResolvedValue({
      id: 9,
      roomId: 1,
      roomName: "Amphi A",
      roomCapacity: 150,
      date: "2026-12-27",
      timeSlot: "14:00-16:00",
    });
    const user = userEvent.setup();
    mount();

    await screen.findByRole("heading", { name: "Amphi A" });
    await user.click(screen.getByRole("button", { name: "Réserver Amphi A" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Créneau horaire"), "14:00-16:00");
    await user.click(screen.getByRole("button", { name: "Confirmer la réservation" }));

    await waitFor(() => expect(createReservation).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ roomId: 1, timeSlot: "14:00-16:00" }),
    ));
    expect(await screen.findByText(/Réservation confirmée/)).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("affiche le message du serveur quand le créneau est déjà pris", async () => {
    const { ApiError } = await import("../api/client");
    vi.mocked(createReservation).mockRejectedValue(
      new ApiError(409, "Ce créneau est déjà réservé pour cette salle. Choisissez un autre horaire."),
    );
    const user = userEvent.setup();
    mount();

    await screen.findByRole("heading", { name: "Amphi A" });
    await user.click(screen.getByRole("button", { name: "Réserver Amphi A" }));
    await user.click(screen.getByRole("button", { name: "Confirmer la réservation" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Ce créneau est déjà réservé");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("grise les créneaux déjà pris ou qui chevauchent une réservation", async () => {
    vi.mocked(getRoomAvailability).mockResolvedValue({
      roomId: 1,
      date: "2026-12-27",
      bookedSlots: ["09:00-11:00"],
    });
    const user = userEvent.setup();
    mount();

    await screen.findByRole("heading", { name: "Amphi A" });
    await user.click(screen.getByRole("button", { name: "Réserver Amphi A" }));

    const select = screen.getByLabelText("Créneau horaire");
    await waitFor(() => expect(screen.getByRole("option", { name: "08:00-10:00" })).toBeDisabled());
    expect(screen.getByRole("option", { name: "08:30-10:30" })).toBeDisabled();
    expect(screen.getByRole("option", { name: "10:00-12:00" })).toBeDisabled();
    expect(screen.getByRole("option", { name: "12:00-14:00" })).toBeEnabled();
    expect(select).toHaveValue("12:00-14:00");
    expect(screen.getByText(/Déjà réservé/)).toHaveTextContent("09:00-11:00");
  });
});

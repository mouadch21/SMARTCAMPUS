import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError, listRooms, type Reservation, type Room } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { AppShell } from "../components/AppShell";
import { Icon, type IconName } from "../components/Icon";
import { ReservationDialog } from "../components/ReservationDialog";

function equipmentIcon(name: string): IconName {
  const n = name.toLowerCase();
  if (n.includes("project")) return "projector";
  if (n.includes("wi-fi") || n.includes("wifi")) return "wifi";
  if (n.includes("ordi")) return "monitor";
  if (n.includes("réseau") || n.includes("reseau")) return "network";
  if (n.includes("tableau")) return "whiteboard";
  if (n.includes("micro")) return "mic";
  if (n.includes("visio")) return "video";
  if (n.includes("écran") || n.includes("ecran")) return "monitor";
  return "check";
}

function formatLongDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const date = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

export function RoomsPage() {
  const { token } = useAuth();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [minimumCapacity, setMinimumCapacity] = useState("");
  const [selectedEquipment, setSelectedEquipment] = useState<string[]>([]);
  const [bookingRoom, setBookingRoom] = useState<Room | null>(null);
  const [confirmed, setConfirmed] = useState<Reservation | null>(null);

  useEffect(() => {
    if (!token) return;

    let active = true;
    setLoading(true);
    setError(null);
    listRooms(token)
      .then((result) => {
        if (active) setRooms(result);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(cause instanceof ApiError
          ? cause.message
          : "Impossible de charger les salles. Réessayez.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  const equipmentOptions = useMemo(
    () => [...new Set(rooms.flatMap((room) => room.equipment))].sort((a, b) => a.localeCompare(b)),
    [rooms],
  );
  const filteredRooms = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    const capacity = minimumCapacity === "" ? 0 : Number(minimumCapacity);

    return rooms.filter((room) => {
      const matchesSearch = !query
        || room.name.toLocaleLowerCase().includes(query)
        || room.equipment.some((item) => item.toLocaleLowerCase().includes(query));
      const matchesCapacity = room.capacity >= capacity;
      const matchesEquipment = selectedEquipment.every((item) => room.equipment.includes(item));
      return matchesSearch && matchesCapacity && matchesEquipment;
    });
  }, [rooms, search, minimumCapacity, selectedEquipment]);

  function toggleEquipment(equipment: string) {
    setSelectedEquipment((current) => current.includes(equipment)
      ? current.filter((item) => item !== equipment)
      : [...current, equipment]);
  }

  function clearFilters() {
    setSearch("");
    setMinimumCapacity("");
    setSelectedEquipment([]);
  }

  const hasFilters = search !== "" || minimumCapacity !== "" || selectedEquipment.length > 0;
  const isFiltered = filteredRooms.length !== rooms.length;

  return (
    <AppShell>
      <main className="content page-enter">
        <header className="page-head">
          <div>
            <span className="eyebrow">
              <Icon name="building" size={14} />
              Catalogue · ENSA Khouribga
            </span>
            <h1>Salles disponibles</h1>
            <p className="muted">
              Toutes les salles de l’ENSA Khouribga : trouvez un espace adapté et réservez-le en quelques clics.
            </p>
          </div>
          {!loading && !error && (
            <div className="head-stat">
              <strong>{filteredRooms.length}</strong>
              <span>
                {isFiltered
                  ? `sur ${rooms.length} salles`
                  : rooms.length > 1 ? "salles disponibles" : "salle disponible"}
              </span>
            </div>
          )}
        </header>

        {confirmed && (
          <p className="alert ok reservation-success" role="status">
            <Icon name="check" size={17} />
            <span>
              Réservation confirmée : <strong>{confirmed.roomName}</strong> le{" "}
              {formatLongDate(confirmed.date)}, créneau {confirmed.timeSlot}.
            </span>
            <Link className="link-arrow" to="/reservations">
              Voir mes réservations
              <Icon name="arrowRight" size={15} />
            </Link>
          </p>
        )}

        <section className="room-filters" aria-label="Filtres des salles">
          <div className="filters-row">
            <label className="filter-field room-search">
              <span className="filter-label">Rechercher une salle</span>
              <span className="input-icon">
                <Icon name="search" size={18} />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Nom ou équipement"
                />
              </span>
            </label>
            <label className="filter-field">
              <span className="filter-label">Capacité minimale</span>
              <span className="input-icon">
                <Icon name="users" size={18} />
                <input
                  type="number"
                  min="1"
                  value={minimumCapacity}
                  onChange={(event) => setMinimumCapacity(event.target.value)}
                  placeholder="Nombre de personnes"
                />
              </span>
            </label>
            {hasFilters && (
              <button className="btn ghost clear-filters" onClick={clearFilters}>
                <Icon name="close" size={15} />
                Effacer les filtres
              </button>
            )}
          </div>
          {equipmentOptions.length > 0 && (
            <fieldset className="equipment-filter">
              <legend>Équipements</legend>
              <div className="equipment-options">
                {equipmentOptions.map((item) => (
                  <label
                    key={item}
                    className={`chip${selectedEquipment.includes(item) ? " active" : ""}`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedEquipment.includes(item)}
                      onChange={() => toggleEquipment(item)}
                    />
                    <span>{item}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        </section>

        {loading ? (
          <div className="loading-state" role="status">
            <span className="spinner" aria-hidden="true" />
            Chargement des salles…
          </div>
        ) : error ? (
          <p className="alert err" role="alert">{error}</p>
        ) : filteredRooms.length === 0 ? (
          <section className="empty">
            <span className="empty-ico" aria-hidden="true">
              <Icon name="search" size={26} />
            </span>
            <h2>{rooms.length === 0 ? "Aucune salle disponible" : "Aucun résultat"}</h2>
            <p className="muted">
              {rooms.length === 0
                ? "Les salles disponibles apparaîtront ici."
                : "Modifiez votre recherche ou vos filtres."}
            </p>
          </section>
        ) : (
          <section className="room-list" aria-label="Liste des salles">
            {filteredRooms.map((room, index) => (
              <article className={`room-card tone-${(index % 4) + 1}`} key={room.id}>
                <div className="room-cover">
                  <span className="room-cover-icon" aria-hidden="true">
                    <Icon name="building" size={26} />
                  </span>
                  <span className="room-capacity">{room.capacity} places</span>
                </div>
                <div className="room-card-body">
                  <h2>{room.name}</h2>
                  <h3>Équipements</h3>
                  {room.equipment.length > 0 ? (
                    <ul className="equipment-list">
                      {room.equipment.map((item) => (
                        <li key={item}>
                          <Icon name={equipmentIcon(item)} size={15} />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="muted room-no-equipment">Aucun équipement renseigné.</p>
                  )}
                  <div className="room-card-foot">
                    <button
                      type="button"
                      className="btn primary room-reserve-btn"
                      onClick={() => setBookingRoom(room)}
                      aria-label={`Réserver ${room.name}`}
                    >
                      <Icon name="calendar" size={16} />
                      Réserver
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </section>
        )}

        {bookingRoom && token && (
          <ReservationDialog
            room={bookingRoom}
            token={token}
            onClose={() => setBookingRoom(null)}
            onCreated={(reservation) => {
              setConfirmed(reservation);
              setBookingRoom(null);
            }}
          />
        )}
      </main>
    </AppShell>
  );
}

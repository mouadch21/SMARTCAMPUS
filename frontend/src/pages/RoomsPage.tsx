import { useEffect, useMemo, useState } from "react";
import { ApiError, listRooms, type Room } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { AppShell } from "../components/AppShell";
import { Icon, type IconName } from "../components/Icon";

function equipmentIcon(name: string): IconName {
  const n = name.toLowerCase();
  if (n.includes("project")) return "projector";
  if (n.includes("wi-fi") || n.includes("wifi")) return "wifi";
  if (n.includes("ordi")) return "monitor";
  if (n.includes("réseau") || n.includes("reseau")) return "network";
  if (n.includes("tableau")) return "whiteboard";
  return "check";
}

export function RoomsPage() {
  const { token } = useAuth();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [minimumCapacity, setMinimumCapacity] = useState("");
  const [selectedEquipment, setSelectedEquipment] = useState<string[]>([]);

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

  return (
    <AppShell>
      <main className="content page-enter">
        <header className="page-head">
          <div>
            <span className="eyebrow">
              <Icon name="building" size={14} />
              Catalogue
            </span>
            <h1>Salles disponibles</h1>
            <p className="muted">Trouvez un espace adapté à votre activité.</p>
          </div>
          {!loading && !error && (
            <div className="head-stat">
              <strong>{filteredRooms.length}</strong>
              <span>{filteredRooms.length > 1 ? "salles affichées" : "salle affichée"}</span>
            </div>
          )}
        </header>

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
                </div>
              </article>
            ))}
          </section>
        )}
      </main>
    </AppShell>
  );
}

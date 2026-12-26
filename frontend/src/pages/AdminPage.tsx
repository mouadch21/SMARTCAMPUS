import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  ApiError,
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
  type RoomInput,
} from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { AppShell } from "../components/AppShell";
import { Field } from "../components/Field";
import { Icon } from "../components/Icon";

type Tab = "users" | "rooms" | "reservations";

const TABS: { id: Tab; label: string; icon: "users" | "building" | "calendar" }[] = [
  { id: "users", label: "Utilisateurs", icon: "users" },
  { id: "rooms", label: "Salles", icon: "building" },
  { id: "reservations", label: "Réservations", icon: "calendar" },
];

function formatDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const date = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleDateString("fr-FR", {
        weekday: "short", year: "numeric", month: "short", day: "numeric",
      });
}

interface RoomDialogProps {
  room: Room | null;
  token: string;
  onClose: () => void;
  onSaved: (room: Room, created: boolean) => void;
}

function RoomFormDialog({ room, token, onClose, onSaved }: RoomDialogProps) {
  const [name, setName] = useState(room?.name ?? "");
  const [capacity, setCapacity] = useState(room ? String(room.capacity) : "");
  const [equipment, setEquipment] = useState((room?.equipment ?? []).join(", "));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isEdit = room !== null;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [busy, onClose]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Le nom de la salle est obligatoire.");
      return;
    }
    const capacityValue = Number(capacity);
    if (!Number.isInteger(capacityValue) || capacityValue <= 0 || capacityValue > 10000) {
      setError("La capacité doit être un nombre entre 1 et 10000.");
      return;
    }
    const items = equipment
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    const input: RoomInput = {
      name: trimmedName,
      capacity: capacityValue,
      equipment: items,
    };
    setBusy(true);
    try {
      const saved = isEdit
        ? await updateRoom(token, room.id, input)
        : await createRoom(token, input);
      onSaved(saved, !isEdit);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Une erreur est survenue.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="dialog-overlay"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        className="room-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="room-dialog-title"
      >
        <div className="dialog-head">
          <div>
            <span className="eyebrow">
              <Icon name="building" size={14} />
              Administration
            </span>
            <h2 id="room-dialog-title">{isEdit ? "Modifier la salle" : "Ajouter une salle"}</h2>
          </div>
          <button
            type="button"
            className="icon-btn dialog-close"
            aria-label="Fermer"
            onClick={onClose}
            disabled={busy}
          >
            <Icon name="close" size={18} />
          </button>
        </div>
        {error && (
          <p className="alert err" role="alert">{error}</p>
        )}
        <form className="dialog-form" onSubmit={onSubmit} noValidate>
          <Field
            label="Nom de la salle"
            type="text"
            icon="building"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <Field
            label="Capacité"
            type="number"
            min={1}
            max={10000}
            icon="users"
            value={capacity}
            onChange={(event) => setCapacity(event.target.value)}
          />
          <Field
            label="Équipements"
            type="text"
            icon="projector"
            placeholder="Projecteur, Wi-Fi, Tableau blanc"
            value={equipment}
            onChange={(event) => setEquipment(event.target.value)}
          />
          <p className="muted small dialog-hint">
            Séparez les équipements par des virgules.
          </p>
          <div className="dialog-actions">
            <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>
              Annuler
            </button>
            <button type="submit" className="btn primary" disabled={busy}>
              {busy ? "Enregistrement…" : isEdit ? "Enregistrer" : "Créer la salle"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AdminPage() {
  const { token, email } = useAuth();
  const [tab, setTab] = useState<Tab>("users");
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [reservations, setReservations] = useState<AdminReservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [roomDialog, setRoomDialog] = useState<{ room: Room | null } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const loadAll = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [userList, roomList, reservationList] = await Promise.all([
        listAdminUsers(token),
        listRooms(token),
        listAdminReservations(token),
      ]);
      setUsers(userList);
      setRooms(roomList);
      setReservations(reservationList);
    } catch (cause) {
      setLoadError(cause instanceof ApiError
        ? cause.message
        : "Impossible de charger les données d'administration.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function flash(message: string) {
    setActionError(null);
    setNotice(message);
  }

  async function onUnlock(user: AdminUser) {
    if (!token) return;
    setBusyKey(`user-${user.id}`);
    setActionError(null);
    setNotice(null);
    try {
      const updated = await unlockUser(token, user.id);
      setUsers((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      flash(`Compte ${user.email} débloqué.`);
    } catch (cause) {
      setActionError(cause instanceof ApiError ? cause.message : "Impossible de débloquer ce compte.");
    } finally {
      setBusyKey(null);
    }
  }

  async function onToggleActive(user: AdminUser) {
    if (!token) return;
    setBusyKey(`user-${user.id}`);
    setActionError(null);
    setNotice(null);
    try {
      const updated = await setUserActive(token, user.id, !user.active);
      setUsers((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      flash(updated.active
        ? `Compte ${user.email} activé.`
        : `Compte ${user.email} désactivé.`);
    } catch (cause) {
      setActionError(cause instanceof ApiError
        ? cause.message
        : "Impossible de modifier ce compte.");
    } finally {
      setBusyKey(null);
    }
  }

  async function onDeleteRoom(room: Room) {
    if (!token) return;
    setBusyKey(`room-${room.id}`);
    setActionError(null);
    setNotice(null);
    try {
      await deleteRoom(token, room.id);
      setRooms((prev) => prev.filter((item) => item.id !== room.id));
      setConfirmDeleteId(null);
      flash(`Salle ${room.name} supprimée.`);
    } catch (cause) {
      setActionError(cause instanceof ApiError
        ? cause.message
        : "Impossible de supprimer cette salle.");
    } finally {
      setBusyKey(null);
    }
  }

  const sortedRooms = [...rooms].sort((a, b) => a.name.localeCompare(b.name, "fr"));

  return (
    <AppShell>
      <main className="content page-enter">
        <header className="page-head">
          <div>
            <span className="eyebrow">
              <Icon name="shield" size={14} />
              Administration
            </span>
            <h1>Espace admin</h1>
            <p className="muted">
              Gérez les comptes utilisateurs, les salles du campus et toutes les réservations.
            </p>
          </div>
          {!loading && !loadError && (
            <div className="head-stat">
              <strong>{users.length}</strong>
              <span>{users.length > 1 ? "comptes" : "compte"}</span>
            </div>
          )}
        </header>

        <div className="admin-tabs" role="tablist" aria-label="Sections d'administration">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`admin-tab-${item.id}`}
              aria-selected={tab === item.id}
              aria-controls={`admin-panel-${item.id}`}
              className={`admin-tab${tab === item.id ? " active" : ""}`}
              onClick={() => {
                setTab(item.id);
                setNotice(null);
                setActionError(null);
                setConfirmDeleteId(null);
              }}
            >
              <Icon name={item.icon} size={16} />
              {item.label}
            </button>
          ))}
        </div>

        {notice && <p className="alert ok" role="status">{notice}</p>}
        {actionError && <p className="alert err" role="alert">{actionError}</p>}

        {loading ? (
          <div className="loading-state" role="status">
            <span className="spinner" aria-hidden="true" />
            Chargement de l'administration…
          </div>
        ) : loadError ? (
          <p className="alert err" role="alert">{loadError}</p>
        ) : (
          <>
            {tab === "users" && (
              <section
                className="panel admin-panel"
                role="tabpanel"
                id="admin-panel-users"
                aria-labelledby="admin-tab-users"
              >
                <div className="panel-head">
                  <span className="panel-icon">
                    <Icon name="users" size={18} />
                  </span>
                  <h2>Comptes utilisateurs</h2>
                </div>
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th scope="col">Utilisateur</th>
                        <th scope="col">Rôle</th>
                        <th scope="col">Statut</th>
                        <th scope="col">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.map((user) => {
                        const isSelf = email !== null && user.email.toLowerCase() === email.toLowerCase();
                        const rowBusy = busyKey === `user-${user.id}`;
                        return (
                          <tr key={user.id}>
                            <td>
                              <span className="admin-email">{user.email}</span>
                              {user.failedLoginAttempts > 0 && (
                                <span className="admin-sub">
                                  {user.failedLoginAttempts} tentative
                                  {user.failedLoginAttempts > 1 ? "s" : ""} échouée
                                  {user.failedLoginAttempts > 1 ? "s" : ""}
                                </span>
                              )}
                            </td>
                            <td>
                              <span className={`admin-badge${user.role === "ADMIN" ? " admin" : ""}`}>
                                {user.role === "ADMIN" ? "Admin" : "Utilisateur"}
                              </span>
                            </td>
                            <td>
                              <span className={`admin-badge${user.active ? " ok" : " off"}`}>
                                {user.active ? "Actif" : "Désactivé"}
                              </span>
                              {user.locked && (
                                <span className="admin-badge warn">Verrouillé</span>
                              )}
                            </td>
                            <td>
                              <div className="admin-row-actions">
                                {(user.locked || user.failedLoginAttempts > 0) && (
                                  <button
                                    type="button"
                                    className="btn ghost small-btn"
                                    aria-label={`Débloquer le compte ${user.email}`}
                                    onClick={() => onUnlock(user)}
                                    disabled={rowBusy}
                                  >
                                    <Icon name="lock" size={14} />
                                    Débloquer
                                  </button>
                                )}
                                {!isSelf && (
                                  <button
                                    type="button"
                                    className={`btn small-btn ${user.active ? "ghost danger-hover" : "ghost"}`}
                                    aria-label={
                                      user.active
                                        ? `Désactiver le compte ${user.email}`
                                        : `Activer le compte ${user.email}`
                                    }
                                    onClick={() => onToggleActive(user)}
                                    disabled={rowBusy}
                                  >
                                    <Icon name={user.active ? "close" : "check"} size={14} />
                                    {user.active ? "Désactiver" : "Activer"}
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {tab === "rooms" && (
              <section
                className="panel admin-panel"
                role="tabpanel"
                id="admin-panel-rooms"
                aria-labelledby="admin-tab-rooms"
              >
                <div className="panel-head admin-panel-head">
                  <div className="admin-panel-title">
                    <span className="panel-icon">
                      <Icon name="building" size={18} />
                    </span>
                    <h2>Gestion des salles</h2>
                  </div>
                  <button
                    type="button"
                    className="btn primary small-btn"
                    onClick={() => {
                      setNotice(null);
                      setActionError(null);
                      setRoomDialog({ room: null });
                    }}
                  >
                    <Icon name="plus" size={15} />
                    Ajouter une salle
                  </button>
                </div>
                {sortedRooms.length === 0 ? (
                  <p className="muted">Aucune salle enregistrée pour le moment.</p>
                ) : (
                  <div className="admin-room-grid">
                    {sortedRooms.map((room) => {
                      const roomBusy = busyKey === `room-${room.id}`;
                      return (
                        <article className="admin-room-card" key={room.id}>
                          <div className="admin-room-head">
                            <h3>{room.name}</h3>
                            <span className="admin-room-cap">
                              <Icon name="users" size={14} />
                              {room.capacity} places
                            </span>
                          </div>
                          {room.equipment.length > 0 ? (
                            <ul className="admin-room-equipment" aria-label={`Équipements de ${room.name}`}>
                              {room.equipment.map((item) => (
                                <li key={item}>{item}</li>
                              ))}
                            </ul>
                          ) : (
                            <p className="muted small">Aucun équipement renseigné.</p>
                          )}
                          <div className="admin-row-actions admin-room-actions">
                            {confirmDeleteId === room.id ? (
                              <span
                                className="confirm"
                                role="alertdialog"
                                aria-label={`Confirmer la suppression de ${room.name}`}
                              >
                                <button
                                  type="button"
                                  className="btn danger small-btn"
                                  onClick={() => onDeleteRoom(room)}
                                  disabled={roomBusy}
                                >
                                  {roomBusy ? "Suppression…" : "Confirmer la suppression"}
                                </button>
                                <button
                                  type="button"
                                  className="btn ghost small-btn"
                                  onClick={() => setConfirmDeleteId(null)}
                                  disabled={roomBusy}
                                >
                                  Annuler
                                </button>
                              </span>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  className="btn ghost small-btn"
                                  aria-label={`Modifier ${room.name}`}
                                  onClick={() => {
                                    setNotice(null);
                                    setActionError(null);
                                    setRoomDialog({ room });
                                  }}
                                >
                                  <Icon name="edit" size={14} />
                                  Modifier
                                </button>
                                <button
                                  type="button"
                                  className="btn ghost danger-hover small-btn"
                                  aria-label={`Supprimer ${room.name}`}
                                  onClick={() => {
                                    setNotice(null);
                                    setActionError(null);
                                    setConfirmDeleteId(room.id);
                                  }}
                                >
                                  <Icon name="trash" size={14} />
                                  Supprimer
                                </button>
                              </>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {tab === "reservations" && (
              <section
                className="panel admin-panel"
                role="tabpanel"
                id="admin-panel-reservations"
                aria-labelledby="admin-tab-reservations"
              >
                <div className="panel-head">
                  <span className="panel-icon">
                    <Icon name="calendar" size={18} />
                  </span>
                  <h2>Toutes les réservations</h2>
                </div>
                {reservations.length === 0 ? (
                  <p className="muted">Aucune réservation enregistrée.</p>
                ) : (
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th scope="col">Propriétaire</th>
                          <th scope="col">Salle</th>
                          <th scope="col">Date</th>
                          <th scope="col">Créneau</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reservations.map((reservation) => (
                          <tr key={reservation.id}>
                            <td>{reservation.ownerEmail}</td>
                            <td>{reservation.roomName}</td>
                            <td className="reservation-date">{formatDate(reservation.date)}</td>
                            <td>
                              <span className="reservation-slot">
                                <Icon name="clock" size={14} />
                                {reservation.timeSlot}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}
          </>
        )}

        {roomDialog && token && (
          <RoomFormDialog
            room={roomDialog.room}
            token={token}
            onClose={() => setRoomDialog(null)}
            onSaved={(saved, created) => {
              setRooms((prev) => (created
                ? [...prev, saved]
                : prev.map((item) => (item.id === saved.id ? saved : item))));
              setRoomDialog(null);
              flash(created ? `Salle ${saved.name} créée.` : `Salle ${saved.name} modifiée.`);
            }}
          />
        )}
      </main>
    </AppShell>
  );
}

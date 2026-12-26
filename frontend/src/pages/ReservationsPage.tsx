import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ApiError,
  cancelReservation,
  listMyReservations,
  listRooms,
  type Reservation,
  type Room,
} from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { AppShell } from "../components/AppShell";
import { Icon } from "../components/Icon";
import { ReservationDialog } from "../components/ReservationDialog";

function formatDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const date = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleDateString("fr-FR", {
        weekday: "long", year: "numeric", month: "long", day: "numeric",
      });
}

function startTime(reservation: Reservation): number {
  const [start] = reservation.timeSlot.split("-");
  return new Date(reservation.date + "T" + (start ?? "").trim()).getTime();
}

function badgeParts(iso: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const date = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(iso);
  if (Number.isNaN(date.getTime())) return { day: "--", month: "" };
  return {
    day: String(date.getDate()).padStart(2, "0"),
    month: date.toLocaleDateString("fr-FR", { month: "short" }).replace(".", ""),
  };
}

export function ReservationsPage() {
  const { token } = useAuth();
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Reservation | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [rooms, setRooms] = useState<Room[] | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    setLoading(true);
    setError(null);

    listMyReservations(token)
      .then((data) => { if (active) setReservations(data); })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(cause instanceof ApiError
          ? cause.message
          : "Impossible de charger vos réservations. Réessayez.");
      })
      .finally(() => { if (active) setLoading(false); });

    return () => { active = false; };
  }, [token]);

  function openEdit(reservation: Reservation) {
    setNotice(null);
    setCancelError(null);
    setEditing(reservation);
    if (rooms === null && token) {
      listRooms(token)
        .then((list) => setRooms(list))
        .catch(() => setRooms([]));
    }
  }

  async function handleCancel(id: number) {
    if (!token) return;
    setCancellingId(id);
    setCancelError(null);
    try {
      await cancelReservation(token, id);
      setReservations((prev) => prev.filter((r) => r.id !== id));
      setConfirmId(null);
      setNotice(null);
    } catch (cause: unknown) {
      setCancelError(cause instanceof ApiError
        ? cause.message
        : "Impossible d'annuler la réservation. Réessayez.");
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <AppShell>
      <main className="content page-enter">
        <header className="page-head">
          <div>
            <span className="eyebrow">
              <Icon name="calendar" size={14} />
              Planning
            </span>
            <h1>Mes réservations</h1>
            <p className="muted">Consultez et gérez vos réservations de salles.</p>
          </div>
          {!loading && !error && reservations.length > 0 && (
            <div className="head-stat">
              <strong>{reservations.length}</strong>
              <span>{reservations.length > 1 ? "réservations" : "réservation"}</span>
            </div>
          )}
        </header>

        {notice && (
          <p className="alert ok" role="status">{notice}</p>
        )}

        {cancelError && (
          <p className="alert err" role="alert">{cancelError}</p>
        )}

        {loading ? (
          <div className="loading-state" role="status">
            <span className="spinner" aria-hidden="true" />
            Chargement de vos réservations…
          </div>
        ) : error ? (
          <p className="alert err" role="alert">{error}</p>
        ) : reservations.length === 0 ? (
          <section className="empty">
            <span className="empty-ico" aria-hidden="true">
              <Icon name="calendar" size={26} />
            </span>
            <h2>Aucune réservation</h2>
            <p className="muted">Vous n'avez pas encore effectué de réservation.</p>
            <Link className="btn primary room-link" to="/salles">
              Consulter les salles
              <Icon name="arrowRight" size={17} />
            </Link>
          </section>
        ) : (
          <section className="reservation-list" aria-label="Liste de mes réservations">
            {reservations.map((res) => {
              const badge = badgeParts(res.date);
              const isPast = startTime(res) < Date.now();
              return (
                <article className="reservation-card" key={res.id}>
                  <div className="reservation-card-heading">
                    <span className={`res-date-badge${isPast ? " past" : ""}`} aria-hidden="true">
                      <strong>{badge.day}</strong>
                      <span>{badge.month}</span>
                    </span>
                    <div className="res-title">
                      <h2>{res.roomName}</h2>
                      <span className="reservation-slot">
                        <Icon name="clock" size={14} />
                        {res.timeSlot}
                      </span>
                    </div>
                    <span className={`status-badge ${isPast ? "past" : "upcoming"}`}>
                      {isPast ? "Passée" : "À venir"}
                    </span>
                  </div>
                  <dl className="reservation-details">
                    <div>
                      <dt>
                        <Icon name="calendar" size={15} />
                        Date
                      </dt>
                      <dd className="reservation-date">{formatDate(res.date)}</dd>
                    </div>
                    {res.roomCapacity !== undefined && (
                      <div>
                        <dt>
                          <Icon name="users" size={15} />
                          Capacité
                        </dt>
                        <dd>{res.roomCapacity} places</dd>
                      </div>
                    )}
                  </dl>

                  <div className="reservation-footer">
                    {confirmId === res.id ? (
                      <span
                        className="confirm"
                        role="alertdialog"
                        aria-label={`Confirmer l'annulation de la réservation pour ${res.roomName}`}
                      >
                        <button
                          className="btn danger"
                          onClick={() => handleCancel(res.id)}
                          disabled={cancellingId === res.id}
                        >
                          {cancellingId === res.id ? "Annulation…" : "Confirmer l'annulation"}
                        </button>
                        <button
                          className="btn ghost"
                          onClick={() => setConfirmId(null)}
                          disabled={cancellingId === res.id}
                        >
                          Retour
                        </button>
                      </span>
                    ) : (
                      <div className="reservation-actions">
                        {!isPast && (
                          <button
                            className="btn ghost"
                            onClick={() => openEdit(res)}
                          >
                            <Icon name="calendar" size={15} />
                            Modifier la réservation
                          </button>
                        )}
                        <button
                          className="btn ghost danger-hover"
                          onClick={() => setConfirmId(res.id)}
                        >
                          <Icon name="trash" size={15} />
                          Annuler la réservation
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </section>
        )}

        {editing && token && (
          <ReservationDialog
            room={{
              id: editing.roomId,
              name: editing.roomName,
              capacity: editing.roomCapacity ?? 0,
              equipment: [],
            }}
            token={token}
            reservation={editing}
            rooms={rooms ?? undefined}
            onClose={() => setEditing(null)}
            onUpdated={(updated) => {
              setReservations((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
              setEditing(null);
              setNotice("Réservation modifiée avec succès.");
            }}
          />
        )}
      </main>
    </AppShell>
  );
}

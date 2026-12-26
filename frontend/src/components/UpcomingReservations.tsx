import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listMyReservations, type Reservation } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { Icon } from "./Icon";

const dateFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "full" });

function startTime(reservation: Reservation) {
  const [start] = reservation.timeSlot.split("-");
  return new Date(reservation.date + "T" + start.trim()).getTime();
}

function badgeParts(reservation: Reservation) {
  const [year, month, day] = reservation.date.split("-").map(Number);
  const date = Number.isFinite(year) && Number.isFinite(month) && Number.isFinite(day)
    ? new Date(year, month - 1, day)
    : new Date(startTime(reservation));
  return {
    day: String(date.getDate()).padStart(2, "0"),
    month: date.toLocaleDateString("fr-FR", { month: "short" }).replace(".", ""),
  };
}

export function UpcomingReservations({ now }: { now: number }) {
  const { token } = useAuth();
  const [reservations, setReservations] = useState<Reservation[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!token) return;
    let active = true;
    setFailed(false);
    setReservations(null);
    listMyReservations(token)
      .then((items) => {
        if (active) setReservations([...items].sort((a, b) => startTime(a) - startTime(b)));
      })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [token]);

  const upcoming = reservations?.filter((item) => startTime(item) > now);

  return (
    <section className="upcoming" aria-labelledby="upcoming-title">
      <div className="upcoming-heading">
        <div className="section-heading">
          <span className="section-icon">
            <Icon name="calendar" size={18} />
          </span>
          <h2 id="upcoming-title">Mes prochaines réservations</h2>
        </div>
        <Link className="link-arrow" to="/reservations">
          Toutes mes réservations
          <Icon name="arrowRight" size={15} />
        </Link>
      </div>
      {failed ? (
        <p className="alert err" role="alert">Impossible de charger vos réservations.</p>
      ) : !upcoming ? (
        <p className="loading-line" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          Chargement de vos réservations…
        </p>
      ) : upcoming.length === 0 ? (
        <div className="upcoming-empty">
          <span className="empty-ico" aria-hidden="true">
            <Icon name="calendar" size={24} />
          </span>
          <p className="muted">Vous n’avez aucune réservation à venir.</p>
        </div>
      ) : (
        <ol className="agenda">
          {upcoming.map((item) => {
            const badge = badgeParts(item);
            return (
              <li key={item.id}>
                <span className="agenda-date" aria-hidden="true">
                  <strong>{badge.day}</strong>
                  <span>{badge.month}</span>
                </span>
                <div className="agenda-info">
                  <strong>{item.roomName}</strong>
                  <time dateTime={item.date}>{dateFormat.format(startTime(item))}</time>
                </div>
                <span className="reservation-slot">
                  <Icon name="clock" size={14} />
                  {item.timeSlot}
                </span>
                <details>
                  <summary>Voir les détails</summary>
                  <div>Réservation n° {item.id}</div>
                  {item.roomCapacity !== undefined && (
                    <div>Capacité de la salle · {item.roomCapacity} places</div>
                  )}
                </details>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

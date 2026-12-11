import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listMyReservations, type Reservation } from "../api/client";
import { useAuth } from "../auth/AuthContext";

const dateFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "full" });

function startTime(reservation: Reservation) {
  const [start] = reservation.timeSlot.split("-");
  return new Date(reservation.date + "T" + start.trim()).getTime();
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
        <h2 id="upcoming-title">Mes prochaines réservations</h2>
        <Link to="/reservations">Toutes mes réservations</Link>
      </div>
      {failed ? (
        <p className="alert err" role="alert">Impossible de charger vos réservations.</p>
      ) : !upcoming ? (
        <p aria-live="polite">Chargement de vos réservations…</p>
      ) : upcoming.length === 0 ? (
        <p className="muted">Vous n’avez aucune réservation à venir.</p>
      ) : (
        <ol className="agenda">
          {upcoming.map((item) => (
            <li key={item.id}>
              <div>
                <strong>{item.roomName}</strong>
                <time dateTime={item.date}>{dateFormat.format(startTime(item))}</time>
              </div>
              <span className="reservation-slot">{item.timeSlot}</span>
              <details>
                <summary>Voir les détails</summary>
                <div>Réservation n° {item.id}</div>
                {item.roomCapacity !== undefined && <div>Capacité de la salle · {item.roomCapacity} places</div>}
              </details>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

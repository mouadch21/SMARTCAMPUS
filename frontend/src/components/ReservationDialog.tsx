import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, createReservation, type Reservation, type Room } from "../api/client";
import { Icon } from "./Icon";

const TIME_SLOTS = [
  "08:00-10:00",
  "08:30-10:30",
  "10:00-12:00",
  "12:00-14:00",
  "14:00-16:00",
  "16:00-18:00",
  "18:00-20:00",
];

function isoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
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

interface ReservationDialogProps {
  room: Room;
  token: string;
  onClose: () => void;
  onCreated: (reservation: Reservation) => void;
}

export function ReservationDialog({ room, token, onClose, onCreated }: ReservationDialogProps) {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const today = isoDate(new Date());

  const [date, setDate] = useState(isoDate(tomorrow));
  const [timeSlot, setTimeSlot] = useState(TIME_SLOTS[2]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !submitting) onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose, submitting]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const reservation = await createReservation(token, { roomId: room.id, date, timeSlot });
      onCreated(reservation);
    } catch (cause) {
      setError(cause instanceof ApiError
        ? cause.message
        : "Impossible de créer la réservation. Réessayez.");
      setSubmitting(false);
    }
  }

  return (
    <div
      className="dialog-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}
    >
      <div
        className="room-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reservation-dialog-title"
        tabIndex={-1}
        ref={dialogRef}
      >
        <div className="dialog-head">
          <div>
            <span className="eyebrow">
              <Icon name="calendar" size={14} />
              Nouvelle réservation
            </span>
            <h2 id="reservation-dialog-title">{room.name}</h2>
            <p className="dialog-room-meta">
              <Icon name="users" size={14} />
              {room.capacity} places
              {room.equipment.length > 0 && (
                <>
                  <span className="dialog-dot" aria-hidden="true">·</span>
                  {room.equipment.join(", ")}
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            className="icon-btn dialog-close"
            onClick={onClose}
            disabled={submitting}
            aria-label="Fermer"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <form className="dialog-form" onSubmit={handleSubmit}>
          <label className="filter-field">
            <span className="filter-label">Date</span>
            <span className="input-icon">
              <Icon name="calendar" size={18} />
              <input
                type="date"
                value={date}
                min={today}
                required
                onChange={(event) => setDate(event.target.value)}
              />
            </span>
          </label>
          <label className="filter-field">
            <span className="filter-label">Créneau horaire</span>
            <span className="input-icon">
              <Icon name="clock" size={18} />
              <select
                value={timeSlot}
                onChange={(event) => setTimeSlot(event.target.value)}
              >
                {TIME_SLOTS.map((slot) => (
                  <option key={slot} value={slot}>{slot}</option>
                ))}
              </select>
            </span>
          </label>

          <p className="dialog-summary">
            <Icon name="info" size={15} />
            {formatLongDate(date)} · {timeSlot}
          </p>

          {error && <p className="alert err" role="alert">{error}</p>}

          <div className="dialog-actions">
            <button type="button" className="btn ghost" onClick={onClose} disabled={submitting}>
              Annuler
            </button>
            <button type="submit" className="btn primary" disabled={submitting}>
              {submitting ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  Réservation…
                </>
              ) : (
                <>
                  <Icon name="check" size={16} />
                  Confirmer la réservation
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

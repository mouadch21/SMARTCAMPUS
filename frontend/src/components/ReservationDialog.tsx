import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ApiError,
  createReservation,
  getRoomAvailability,
  updateReservation,
  type Reservation,
  type Room,
} from "../api/client";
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

function slotMinutes(slot: string): [number, number] | null {
  const match = /^(\d{2}):(\d{2})-(\d{2}):(\d{2})$/.exec(slot.trim());
  if (!match) return null;
  const start = Number(match[1]) * 60 + Number(match[2]);
  const end = Number(match[3]) * 60 + Number(match[4]);
  return start < end ? [start, end] : null;
}

function slotOverlaps(slot: string, booked: string[]): boolean {
  const range = slotMinutes(slot);
  if (!range) return false;
  return booked.some((busy) => {
    const other = slotMinutes(busy);
    return other !== null && range[0] < other[1] && other[0] < range[1];
  });
}

interface ReservationDialogProps {
  room: Room;
  token: string;
  onClose: () => void;
  onCreated?: (reservation: Reservation) => void;
  /** Mode modification : réservation existante à éditer. */
  reservation?: Reservation;
  /** Salles proposées en modification pour changer de salle. */
  rooms?: Room[];
  onUpdated?: (reservation: Reservation) => void;
}

export function ReservationDialog({
  room,
  token,
  onClose,
  onCreated,
  reservation,
  rooms,
  onUpdated,
}: ReservationDialogProps) {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const today = isoDate(new Date());
  const isEdit = reservation !== undefined;
  const roomOptions = isEdit && rooms && rooms.length > 0
    ? (rooms.some((item) => item.id === room.id) ? rooms : [room, ...rooms])
    : [];

  const [selectedRoomId, setSelectedRoomId] = useState(reservation ? reservation.roomId : room.id);
  const activeRoom = roomOptions.find((item) => item.id === selectedRoomId) ?? room;

  const [date, setDate] = useState(reservation ? reservation.date : isoDate(tomorrow));
  const [timeSlot, setTimeSlot] = useState(reservation ? reservation.timeSlot : TIME_SLOTS[2]);
  const [bookedSlots, setBookedSlots] = useState<string[]>([]);
  const [checkingSlots, setCheckingSlots] = useState(true);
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

  useEffect(() => {
    let active = true;
    setBookedSlots([]);
    setCheckingSlots(true);
    getRoomAvailability(token, activeRoom.id, date, reservation?.id)
      .then((availability) => {
        if (active) setBookedSlots(availability.bookedSlots);
      })
      .catch(() => {
        if (active) setBookedSlots([]);
      })
      .finally(() => {
        if (active) setCheckingSlots(false);
      });
    return () => {
      active = false;
    };
  }, [token, activeRoom.id, date, reservation?.id]);

  useEffect(() => {
    if (checkingSlots) return;
    if (slotOverlaps(timeSlot, bookedSlots)) {
      const firstFree = TIME_SLOTS.find((slot) => !slotOverlaps(slot, bookedSlots));
      if (firstFree) setTimeSlot(firstFree);
    }
  }, [checkingSlots, bookedSlots, timeSlot]);

  const availableSlots = TIME_SLOTS.filter((slot) => !slotOverlaps(slot, bookedSlots));
  const noSlotAvailable = !checkingSlots && availableSlots.length === 0;

  async function refreshAvailability() {
    try {
      const availability = await getRoomAvailability(token, activeRoom.id, date, reservation?.id);
      setBookedSlots(availability.bookedSlots);
    } catch {
      /* Le serveur reste seul juge au moment de valider la réservation. */
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || noSlotAvailable) return;
    setSubmitting(true);
    setError(null);
    try {
      const input = { roomId: activeRoom.id, date, timeSlot };
      if (reservation) {
        const updated = await updateReservation(token, reservation.id, input);
        onUpdated?.(updated);
      } else {
        const created = await createReservation(token, input);
        onCreated?.(created);
      }
    } catch (cause) {
      setError(cause instanceof ApiError
        ? cause.message
        : isEdit
          ? "Impossible de modifier la réservation. Réessayez."
          : "Impossible de créer la réservation. Réessayez.");
      setSubmitting(false);
      if (cause instanceof ApiError && cause.status === 409) {
        void refreshAvailability();
      }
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
              {isEdit ? "Modifier la réservation" : "Nouvelle réservation"}
            </span>
            <h2 id="reservation-dialog-title">{activeRoom.name}</h2>
            <p className="dialog-room-meta">
              <Icon name="users" size={14} />
              {activeRoom.capacity} places
              {activeRoom.equipment.length > 0 && (
                <>
                  <span className="dialog-dot" aria-hidden="true">·</span>
                  {activeRoom.equipment.join(", ")}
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
          {roomOptions.length > 0 && (
            <label className="filter-field">
              <span className="filter-label">Salle</span>
              <span className="input-icon">
                <Icon name="building" size={18} />
                <select
                  value={selectedRoomId}
                  onChange={(event) => {
                    setError(null);
                    setSelectedRoomId(Number(event.target.value));
                  }}
                >
                  {roomOptions.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </span>
            </label>
          )}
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
                  <option key={slot} value={slot} disabled={slotOverlaps(slot, bookedSlots)}>
                    {slot}
                  </option>
                ))}
              </select>
            </span>
          </label>

          {(checkingSlots || bookedSlots.length > 0) && (
            <p className="dialog-availability">
              <Icon name="info" size={14} />
              {checkingSlots ? (
                "Vérification des disponibilités…"
              ) : (
                <span>Déjà réservé : <strong>{bookedSlots.join(" · ")}</strong></span>
              )}
            </p>
          )}

          <p className="dialog-summary">
            <Icon name="info" size={15} />
            {formatLongDate(date)} · {timeSlot}
          </p>

          {noSlotAvailable && (
            <p className="alert err" role="alert">
              Tous les créneaux sont déjà réservés pour cette date. Choisissez une autre date.
            </p>
          )}

          {error && <p className="alert err" role="alert">{error}</p>}

          <div className="dialog-actions">
            <button type="button" className="btn ghost" onClick={onClose} disabled={submitting}>
              Annuler
            </button>
            <button type="submit" className="btn primary" disabled={submitting || noSlotAvailable}>
              {submitting ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  {isEdit ? "Enregistrement…" : "Réservation…"}
                </>
              ) : (
                <>
                  <Icon name="check" size={16} />
                  {isEdit ? "Enregistrer les modifications" : "Confirmer la réservation"}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listRooms } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { displayName } from "../auth/session";
import { AppShell } from "../components/AppShell";
import { Icon } from "../components/Icon";
import { UpcomingReservations } from "../components/UpcomingReservations";

const sessionDate = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" });
const sessionTime = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });

export function DashboardPage() {
  const { email, expiresAt, token } = useAuth();
  const [roomCount, setRoomCount] = useState<number | null>(null);
  const now = Date.now();

  useEffect(() => {
    if (!token) return;
    let active = true;
    listRooms(token)
      .then((rooms) => {
        if (active) setRoomCount(rooms.length);
      })
      .catch(() => {
        if (active) setRoomCount(null);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const name = displayName(email);
  const today = new Date(now);
  const dayNumber = String(today.getDate()).padStart(2, "0");
  const monthName = today.toLocaleDateString("fr-FR", { month: "long" });
  const weekdayName = today.toLocaleDateString("fr-FR", { weekday: "long" });
  const sessionEnd = expiresAt
    ? `${sessionDate.format(expiresAt)} à ${sessionTime.format(expiresAt)}`
    : null;

  return (
    <AppShell>
      <main className="content page-enter">
        <section className="hero">
          <span className="hero-orb hero-orb-1" aria-hidden="true" />
          <span className="hero-orb hero-orb-2" aria-hidden="true" />
          <div className="hero-main">
            <span className="hero-eyebrow">
              <Icon name="sparkles" size={15} />
              Tableau de bord
            </span>
            <h1>Bonjour, {name}</h1>
            <p>
              Vous êtes connecté à SmartCampus. Retrouvez vos réservations et explorez les
              espaces du campus en un clin d’œil.
            </p>
            <div className="hero-actions">
              <Link className="btn hero-btn" to="/salles">
                <Icon name="building" size={18} />
                Explorer les salles
              </Link>
              <Link className="btn hero-btn ghost" to="/assistant">
                <Icon name="sparkles" size={18} />
                Demander à l’assistant
              </Link>
            </div>
          </div>
          <div className="hero-date" aria-hidden="true">
            <span className="hero-date-weekday">{weekdayName}</span>
            <strong className="hero-date-day">{dayNumber}</strong>
            <span className="hero-date-month">{monthName}</span>
            <span className="hero-date-line" />
            <span className="hero-date-label">
              <Icon name="calendar" size={14} />
              Aujourd’hui
            </span>
          </div>
        </section>

        <section className="grid stats-grid">
          <article className="stat stat-account">
            <div className="stat-top">
              <span className="stat-icon">
                <Icon name="mail" size={18} />
              </span>
              <span className="stat-label">Compte</span>
            </div>
            <strong className="stat-value small">{email}</strong>
            <span className="stat-hint">Adresse associée à ce compte</span>
          </article>
          <article className="stat stat-rooms">
            <div className="stat-top">
              <span className="stat-icon">
                <Icon name="building" size={18} />
              </span>
              <span className="stat-label">Salles</span>
            </div>
            <strong className="stat-value">{roomCount ?? "—"}</strong>
            <span className="stat-hint">espaces réservables à l’ENSA Khouribga</span>
          </article>
          <article className="stat stat-session">
            <div className="stat-top">
              <span className="stat-icon">
                <Icon name="clock" size={18} />
              </span>
              <span className="stat-label">Session</span>
            </div>
            <strong className="stat-value">Active</strong>
            <span className="stat-hint">
              {sessionEnd ? `Valable jusqu’au ${sessionEnd}` : "Session en cours"}
            </span>
          </article>
          <article className="stat stat-security">
            <div className="stat-top">
              <span className="stat-icon">
                <Icon name="shield" size={18} />
              </span>
              <span className="stat-label">Sécurité</span>
            </div>
            <strong className="stat-value">Protégée</strong>
            <span className="stat-hint">Authentification vérifiée à chaque requête</span>
          </article>
        </section>

        <div className="dash-columns">
          <UpcomingReservations now={now} />

          <aside className="dash-side">
            <section className="side-card" aria-labelledby="quick-title">
              <div className="section-heading">
                <span className="section-icon">
                  <Icon name="sparkles" size={17} />
                </span>
                <h2 id="quick-title">Accès rapides</h2>
              </div>
              <div className="quick-links">
                <Link className="quick-link" to="/salles">
                  <span className="quick-icon">
                    <Icon name="building" size={18} />
                  </span>
                  <span className="quick-text">
                    <strong>Salles</strong>
                    <small>Parcourir le catalogue</small>
                  </span>
                  <Icon name="chevronRight" size={16} className="quick-chevron" />
                </Link>
                <Link className="quick-link" to="/assistant">
                  <span className="quick-icon">
                    <Icon name="sparkles" size={18} />
                  </span>
                  <span className="quick-text">
                    <strong>Assistant</strong>
                    <small>Poser une question</small>
                  </span>
                  <Icon name="chevronRight" size={16} className="quick-chevron" />
                </Link>
                <Link className="quick-link" to="/profil">
                  <span className="quick-icon">
                    <Icon name="user" size={18} />
                  </span>
                  <span className="quick-text">
                    <strong>Profil</strong>
                    <small>Gérer ma session</small>
                  </span>
                  <Icon name="chevronRight" size={16} className="quick-chevron" />
                </Link>
              </div>
            </section>

            <section className="side-tip" aria-labelledby="tip-title">
              <span className="side-tip-icon" aria-hidden="true">
                <Icon name="shield" size={19} />
              </span>
              <div>
                <h2 id="tip-title">Session protégée</h2>
                <p>Votre session se ferme automatiquement à la fin de la période de connexion.</p>
              </div>
            </section>
          </aside>
        </div>

        <section className="cta-banner">
          <span className="cta-icon" aria-hidden="true">
            <Icon name="building" size={26} />
          </span>
          <div className="cta-text">
            <h2>Besoin d’un espace de travail&nbsp;?</h2>
            <p className="muted">
              Consultez les salles et leurs équipements pour trouver celle qui vous convient.
            </p>
          </div>
          <Link className="btn primary room-link" to="/salles">
            Consulter les salles
            <Icon name="arrowRight" size={17} />
          </Link>
        </section>
      </main>
    </AppShell>
  );
}

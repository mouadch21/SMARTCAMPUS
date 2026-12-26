import type { ReactNode } from "react";
import { Icon } from "../components/Icon";
import { Logo } from "../components/Logo";

export function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="auth-shell">
      <aside className="auth-hero">
        <span className="auth-hero-glow g1" aria-hidden="true" />
        <span className="auth-hero-glow g2" aria-hidden="true" />
        <span className="auth-hero-grid" aria-hidden="true" />
        <div className="auth-hero-top">
          <Logo light />
        </div>
        <div className="auth-hero-content">
          <span className="auth-badge">
            <Icon name="sparkles" size={14} />
            Plateforme campus nouvelle génération
          </span>
          <h2>Votre campus, connecté.</h2>
          <p>Un seul espace sécurisé pour accéder à vos services universitaires.</p>
          <ul className="auth-features">
            <li>
              <span className="feat-ico">
                <Icon name="shield" size={18} />
              </span>
              <div>
                <strong>Authentification sécurisée par jeton JWT</strong>
                <span>Chaque session est signée et vérifiée.</span>
              </div>
            </li>
            <li>
              <span className="feat-ico">
                <Icon name="lock" size={18} />
              </span>
              <div>
                <strong>Verrouillage automatique après 3 échecs</strong>
                <span>Protection contre les tentatives répétées.</span>
              </div>
            </li>
            <li>
              <span className="feat-ico">
                <Icon name="clock" size={18} />
              </span>
              <div>
                <strong>Session fermée à l'expiration du jeton</strong>
                <span>Votre accès reste sous contrôle.</span>
              </div>
            </li>
          </ul>
        </div>
        <div className="auth-hero-foot">
          <span>© SmartCampus</span>
          <span className="auth-hero-tags">Réservations · Salles · Assistant IA</span>
        </div>
      </aside>
      <main className="auth-panel">
        <div className="auth-mobile-logo">
          <Logo />
        </div>
        <div className="auth-card">
          <h1>{title}</h1>
          <p className="muted">{subtitle}</p>
          {children}
        </div>
        <p className="auth-footnote">Projet DevOps · Spring Boot · Docker · Jenkins</p>
      </main>
    </div>
  );
}

import { useEffect, useState, type ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { displayName } from "../auth/session";
import { Icon, type IconName } from "./Icon";
import { Logo } from "./Logo";
import { SessionBanner } from "./SessionBanner";

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  end?: boolean;
}

const NAV_SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: "Espace de travail",
    items: [
      { to: "/", label: "Accueil", icon: "home", end: true },
      { to: "/assistant", label: "Assistant", icon: "sparkles" },
    ],
  },
  {
    title: "Campus",
    items: [
      { to: "/salles", label: "Salles", icon: "building" },
      { to: "/reservations", label: "Mes réservations", icon: "calendar" },
    ],
  },
  {
    title: "Compte",
    items: [{ to: "/profil", label: "Profil", icon: "user" }],
  },
];

const ADMIN_SECTION: { title: string; items: NavItem[] } = {
  title: "Administration",
  items: [{ to: "/admin", label: "Espace admin", icon: "shield" }],
};

const PAGE_TITLES: Record<string, string> = {
  "/": "Accueil",
  "/assistant": "Assistant",
  "/salles": "Salles",
  "/reservations": "Mes réservations",
  "/profil": "Profil",
  "/admin": "Administration",
};

export function AppShell({ children }: { children: ReactNode }) {
  const { email, isAdmin, logout } = useAuth();
  const navSections = isAdmin ? [...NAV_SECTIONS, ADMIN_SECTION] : NAV_SECTIONS;
  const [confirming, setConfirming] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const name = displayName(email);
  const initial = (email ?? "?").charAt(0).toUpperCase();
  const today = new Date().toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const pageTitle = PAGE_TITLES[location.pathname] ?? "Accueil";

  useEffect(() => {
    setMenuOpen(false);
    setConfirming(false);
  }, [location.pathname]);

  return (
    <div className="app">
      <aside className={`sidebar${menuOpen ? " open" : ""}`} id="app-sidebar">
        <div className="sidebar-brand">
          <Logo light />
        </div>

        <nav className="nav" aria-label="Navigation principale">
          {navSections.map((section) => (
            <div className="nav-group" key={section.title}>
              <span className="nav-section">{section.title}</span>
              {section.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
                >
                  <span className="nav-ico">
                    <Icon name={item.icon} size={19} />
                  </span>
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          {confirming ? (
            <div className="logout-confirm" role="alertdialog" aria-label="Confirmer la déconnexion">
              <p>Fermer votre session&nbsp;?</p>
              <div className="confirm">
                <button className="btn danger" onClick={logout}>
                  Confirmer
                </button>
                <button className="btn ghost-dark" onClick={() => setConfirming(false)}>
                  Annuler
                </button>
              </div>
            </div>
          ) : (
            <div className="user-card">
              <span className="avatar" aria-hidden="true">
                {initial}
              </span>
              <div className="user-meta">
                <strong className="user-name">{name}</strong>
                <span className="who">{email}</span>
              </div>
              <button
                type="button"
                className="icon-btn logout-btn"
                aria-label="Se déconnecter"
                title="Se déconnecter"
                onClick={() => setConfirming(true)}
              >
                <Icon name="logout" size={18} />
              </button>
            </div>
          )}
        </div>
      </aside>

      {menuOpen && (
        <button
          type="button"
          className="sidebar-overlay"
          aria-label="Fermer le menu"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <div className="app-main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-btn menu-toggle"
              aria-label={menuOpen ? "Fermer le menu" : "Ouvrir le menu"}
              aria-expanded={menuOpen}
              aria-controls="app-sidebar"
              onClick={() => setMenuOpen((open) => !open)}
            >
              <Icon name={menuOpen ? "close" : "menu"} />
            </button>
            <div className="topbar-heading">
              <span className="topbar-crumb">SmartCampus</span>
              <span className="topbar-sep" aria-hidden="true">
                /
              </span>
              <span className="topbar-page">{pageTitle}</span>
            </div>
          </div>
          <div className="topbar-right">
            <span className="topbar-date">
              <Icon name="calendar" size={16} />
              {today}
            </span>
            <span className="topbar-status">
              <span className="pulse-dot" aria-hidden="true" />
              Session sécurisée
            </span>
          </div>
        </header>
        <SessionBanner />
        {children}
      </div>
    </div>
  );
}

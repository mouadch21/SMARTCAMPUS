import { useEffect, useState, type FormEvent } from "react";
import { ApiError, changePassword } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { decodeJwt } from "../auth/jwt";
import { displayName, formatDateTime, formatRemaining } from "../auth/session";
import { validatePassword } from "../auth/validation";
import { AppShell } from "../components/AppShell";
import { Field } from "../components/Field";
import { Icon } from "../components/Icon";

export function ProfilePage() {
  const { token, email, expiresAt, logout } = useAuth();
  const [now, setNow] = useState(Date.now());
  const [copied, setCopied] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordErrors, setPasswordErrors] = useState<{
    current?: string | null;
    next?: string | null;
    confirm?: string | null;
  }>({});
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordBusy, setPasswordBusy] = useState(false);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  async function onChangePassword(event: FormEvent) {
    event.preventDefault();
    if (!token) return;
    const errs = {
      current: currentPassword ? null : "Le mot de passe actuel est requis.",
      next: validatePassword(newPassword, true),
      confirm: confirmPassword === newPassword ? null : "Les mots de passe ne correspondent pas.",
    };
    setPasswordErrors(errs);
    setPasswordError(null);
    setPasswordSuccess(null);
    if (errs.current || errs.next || errs.confirm) return;
    setPasswordBusy(true);
    try {
      await changePassword(token, currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSuccess("Mot de passe modifié avec succès.");
    } catch (cause) {
      setPasswordError(cause instanceof ApiError ? cause.message : "Une erreur est survenue.");
    } finally {
      setPasswordBusy(false);
    }
  }
  const payload = token ? decodeJwt(token) : null;
  const iat = payload?.iat;
  const exp = payload?.exp;
  const name = displayName(email);
  const totalMs = iat && exp ? (exp - iat) * 1000 : null;
  const remainingPct =
    expiresAt && totalMs
      ? Math.max(0, Math.min(100, ((expiresAt - now) / totalMs) * 100))
      : null;

  async function copyEmail() {
    if (!email) return;
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch { /* presse-papiers indisponible */ }
  }

  return (
    <AppShell>
      <main className="content page-enter">
        <section className="profile-hero">
          <span className="profile-cover" aria-hidden="true" />
          <div className="profile-hero-body">
            <span className="avatar big" aria-hidden="true">{name.charAt(0)}</span>
            <div className="profile-title">
              <span className="eyebrow">
                <Icon name="user" size={14} />
                Profil
              </span>
              <h1>{name}</h1>
              <p className="muted">{email}</p>
            </div>
            <span className="profile-badge">
              <span className="pulse-dot" aria-hidden="true" />
              Session sécurisée
            </span>
          </div>
        </section>

        <div className="profile-grid">
          <section className="panel" aria-labelledby="p-account">
            <div className="panel-head">
              <span className="panel-icon">
                <Icon name="mail" size={18} />
              </span>
              <h2 id="p-account">Compte</h2>
            </div>
            <dl className="kv">
              <dt>Adresse courriel</dt>
              <dd>
                {email}
                <button className="link" onClick={copyEmail}>
                  <Icon name="copy" size={14} />
                  {copied ? "Copié" : "Copier"}
                </button>
              </dd>
              <dt>Authentification</dt>
              <dd>Connexion sécurisée</dd>
            </dl>
          </section>

          <section className="panel" aria-labelledby="p-session">
            <div className="panel-head">
              <span className="panel-icon">
                <Icon name="clock" size={18} />
              </span>
              <h2 id="p-session">Session</h2>
            </div>
            <dl className="kv">
              <dt>Connexion</dt>
              <dd>{iat ? formatDateTime(iat * 1000) : "-"}</dd>
              <dt>Expiration</dt>
              <dd>{expiresAt ? formatDateTime(expiresAt) : "-"}</dd>
              <dt>Temps restant</dt>
              <dd>{expiresAt ? formatRemaining(expiresAt - now) : "-"}</dd>
            </dl>
            {remainingPct !== null && (
              <div className="session-meter" aria-hidden="true">
                <span style={{ width: `${remainingPct}%` }} />
              </div>
            )}
            <p className="muted small">
              Votre session est conservée uniquement dans cet onglet et prend fin à sa fermeture.
            </p>
            <button className="btn ghost" onClick={logout}>
              <Icon name="logout" size={16} />
              Fermer la session
            </button>
          </section>
        </div>

        <section className="panel password-panel" aria-labelledby="p-password">
          <div className="panel-head">
            <span className="panel-icon">
              <Icon name="key" size={18} />
            </span>
            <h2 id="p-password">Mot de passe</h2>
          </div>
          {passwordSuccess && (
            <p className="alert ok" role="status">{passwordSuccess}</p>
          )}
          {passwordError && (
            <p className="alert err" role="alert">{passwordError}</p>
          )}
          <form className="password-form" onSubmit={onChangePassword} noValidate>
            <Field
              label="Mot de passe actuel"
              type="password"
              autoComplete="current-password"
              icon="lock"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              error={passwordErrors.current}
            />
            <Field
              label="Nouveau mot de passe"
              type="password"
              autoComplete="new-password"
              icon="key"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              error={passwordErrors.next}
            />
            <Field
              label="Confirmer le nouveau mot de passe"
              type="password"
              autoComplete="new-password"
              icon="key"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              error={passwordErrors.confirm}
            />
            <button className="btn primary" type="submit" disabled={passwordBusy}>
              {passwordBusy ? "Enregistrement…" : "Changer le mot de passe"}
            </button>
          </form>
        </section>

        <section className="security-strip" aria-label="Bonnes pratiques de sécurité">
          <div className="security-item">
            <span className="security-ico">
              <Icon name="key" size={18} />
            </span>
            <div>
              <strong>Authentification vérifiée</strong>
              <span>Chaque requête est contrôlée avant d’accéder à vos données.</span>
            </div>
          </div>
          <div className="security-item">
            <span className="security-ico">
              <Icon name="lock" size={18} />
            </span>
            <div>
              <strong>Session limitée à cet onglet</strong>
              <span>Vos accès ne sont pas partagés avec d’autres onglets.</span>
            </div>
          </div>
          <div className="security-item">
            <span className="security-ico">
              <Icon name="shield" size={18} />
            </span>
            <div>
              <strong>Expiration automatique</strong>
              <span>La session se ferme automatiquement au bout de sa durée de validité.</span>
            </div>
          </div>
        </section>
      </main>
    </AppShell>
  );
}

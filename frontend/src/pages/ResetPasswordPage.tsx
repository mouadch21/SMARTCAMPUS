import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ApiError, resetPassword } from "../api/client";
import { validatePassword } from "../auth/validation";
import { Field } from "../components/Field";
import { Icon } from "../components/Icon";
import { AuthLayout } from "./AuthLayout";

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const urlToken = searchParams.get("token") ?? "";
  const [token, setToken] = useState(urlToken);
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<{
    token?: string | null;
    newPassword?: string | null;
    confirm?: string | null;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const errs = {
      token: token.trim() ? null : "Le code de réinitialisation est requis.",
      newPassword: validatePassword(newPassword, true),
      confirm: confirm === newPassword ? null : "Les mots de passe ne correspondent pas.",
    };
    setErrors(errs);
    setFormError(null);
    if (errs.token || errs.newPassword || errs.confirm) return;
    setBusy(true);
    try {
      await resetPassword(token.trim(), newPassword);
      setDone(true);
    } catch (cause) {
      setFormError(cause instanceof ApiError ? cause.message : "Une erreur est survenue.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title="Nouveau mot de passe"
      subtitle="Choisissez un nouveau mot de passe pour votre compte."
    >
      {done ? (
        <>
          <div className="alert ok" role="status">
            Mot de passe réinitialisé avec succès. Vous pouvez vous connecter.
          </div>
          <Link className="btn primary" to="/login" state={{ reset: true }}>
            Se connecter
            <Icon name="arrowRight" size={17} />
          </Link>
        </>
      ) : (
        <>
          {formError && <div className="alert err" role="alert">{formError}</div>}
          <form onSubmit={onSubmit} noValidate>
            {!urlToken && (
              <Field
                label="Code de réinitialisation"
                type="text"
                autoComplete="off"
                icon="key"
                value={token}
                onChange={(event) => setToken(event.target.value)}
                error={errors.token}
              />
            )}
            <Field
              label="Nouveau mot de passe"
              type="password"
              autoComplete="new-password"
              icon="lock"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              error={errors.newPassword}
            />
            <Field
              label="Confirmer le mot de passe"
              type="password"
              autoComplete="new-password"
              icon="lock"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              error={errors.confirm}
            />
            <button className="btn primary" type="submit" disabled={busy}>
              {busy ? "Enregistrement…" : "Réinitialiser le mot de passe"}
              <Icon name="arrowRight" size={17} />
            </button>
          </form>
          <p className="switch">
            <Link to="/forgot-password">Demander un nouveau lien</Link>
          </p>
        </>
      )}
    </AuthLayout>
  );
}

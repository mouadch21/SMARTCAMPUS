import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ApiError, forgotPassword } from "../api/client";
import { validateEmail } from "../auth/validation";
import { Field } from "../components/Field";
import { Icon } from "../components/Icon";
import { AuthLayout } from "./AuthLayout";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ message: string; resetToken?: string } | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const emailError = validateEmail(email);
    setError(emailError);
    setFormError(null);
    if (emailError) return;
    setBusy(true);
    try {
      const response = await forgotPassword(email.trim());
      setResult(response);
    } catch (cause) {
      setFormError(cause instanceof ApiError ? cause.message : "Une erreur est survenue.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title="Mot de passe oublié"
      subtitle="Entrez votre adresse courriel pour recevoir un lien de réinitialisation."
    >
      {result ? (
        <>
          <div className="alert ok" role="status">{result.message}</div>
          {result.resetToken && (
            <div className="reset-demo">
              <p className="muted small">
                Mode démonstration : aucun e-mail n’est envoyé. Utilisez le lien ci-dessous pour
                définir un nouveau mot de passe.
              </p>
              <Link
                className="btn primary"
                to={`/reset-password?token=${encodeURIComponent(result.resetToken)}`}
              >
                Réinitialiser mon mot de passe
                <Icon name="arrowRight" size={17} />
              </Link>
            </div>
          )}
          <p className="switch">
            <Link to="/login">Retour à la connexion</Link>
          </p>
        </>
      ) : (
        <>
          {formError && <div className="alert err" role="alert">{formError}</div>}
          <form onSubmit={onSubmit} noValidate>
            <Field
              label="Adresse courriel"
              type="email"
              autoComplete="email"
              icon="mail"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              error={error}
            />
            <button className="btn primary" type="submit" disabled={busy}>
              {busy ? "Envoi…" : "Envoyer le lien"}
              <Icon name="arrowRight" size={17} />
            </button>
          </form>
          <p className="switch">
            <Link to="/login">Retour à la connexion</Link>
          </p>
        </>
      )}
    </AuthLayout>
  );
}

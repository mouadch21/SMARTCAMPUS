import { useId, useState, type InputHTMLAttributes } from "react";
import { Icon, type IconName } from "./Icon";

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string | null;
  icon?: IconName;
}

export function Field({ label, error, type, icon, ...rest }: Props) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const isPwd = type === "password";
  return (
    <div className={`field${error ? " has-error" : ""}`}>
      <label htmlFor={id}>{label}</label>
      <div className={`input-wrap${icon ? " has-icon" : ""}`}>
        {icon && (
          <span className="field-icon" aria-hidden="true">
            <Icon name={icon} size={18} />
          </span>
        )}
        <input
          id={id}
          type={isPwd && shown ? "text" : type}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-err` : undefined}
          {...rest}
        />
        {isPwd && (
          <button
            type="button"
            className="eye"
            onClick={() => setShown((s) => !s)}
            aria-label={shown ? "Masquer le mot de passe" : "Afficher le mot de passe"}
          >
            {shown ? "Masquer" : "Afficher"}
          </button>
        )}
      </div>
      {error && <p id={`${id}-err`} className="field-error" role="alert">{error}</p>}
    </div>
  );
}

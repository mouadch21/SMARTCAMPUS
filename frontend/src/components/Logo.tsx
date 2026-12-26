import { useId } from "react";

export function Logo({ light = false }: { light?: boolean }) {
  const gradientId = `sc-logo-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <div className={`logo${light ? " light" : ""}`}>
      <span className="logo-mark" aria-hidden="true">
        <svg width="36" height="36" viewBox="0 0 36 36">
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#818cf8" />
              <stop offset="0.55" stopColor="#a855f7" />
              <stop offset="1" stopColor="#e879f9" />
            </linearGradient>
          </defs>
          <rect width="36" height="36" rx="11" fill={`url(#${gradientId})`} />
          <path d="M18 9.5 7.5 14.4 18 19.3l10.5-4.9L18 9.5Z" fill="#fff" />
          <path
            d="M12 17.6v4.6c0 2 2.7 3.6 6 3.6s6-1.6 6-3.6v-4.6L18 20.8 12 17.6Z"
            fill="#fff"
            opacity=".82"
          />
          <path d="M28.5 14.4v6" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      </span>
      <span className="logo-text">
        Smart<em>Campus</em>
      </span>
    </div>
  );
}

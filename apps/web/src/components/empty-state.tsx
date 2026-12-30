import type { ReactNode } from "react";
import { Link } from "react-router";
import "../styles/brand.css";

export type EmptyStateArt = "circle" | "plant" | "ledger" | "bell" | "goal";

function Illustration({ art }: { art: EmptyStateArt }) {
  switch (art) {
    case "circle":
      return (
        <svg viewBox="0 0 120 90" role="presentation" focusable="false">
          <circle cx="60" cy="45" r="36" fill="#dff1e5" />
          <circle cx="60" cy="30" r="9" fill="#1b6b45" />
          <circle cx="38" cy="56" r="9" fill="#b9552f" />
          <circle cx="82" cy="56" r="9" fill="#d9a441" />
          <path d="M60 39v6M46 52l9-5M74 52l-9-5" stroke="#144a30" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case "plant":
      return (
        <svg viewBox="0 0 120 90" role="presentation" focusable="false">
          <ellipse cx="60" cy="78" rx="30" ry="6" fill="#efe4d5" />
          <path d="M60 76V38" stroke="#144a30" strokeWidth="3" strokeLinecap="round" />
          <path d="M60 52c-16 0-22-10-22-20 14 0 22 8 22 20z" fill="#1b6b45" />
          <path d="M60 44c14 0 20-9 20-18-13 0-20 7-20 18z" fill="#3aa56e" />
          <circle cx="60" cy="30" r="7" fill="#d9a441" />
        </svg>
      );
    case "ledger":
      return (
        <svg viewBox="0 0 120 90" role="presentation" focusable="false">
          <rect x="30" y="12" width="60" height="68" rx="8" fill="#fffdfb" stroke="#1b6b45" strokeWidth="2" />
          <path d="M42 30h36M42 44h36M42 58h22" stroke="#9fc9ae" strokeWidth="3" strokeLinecap="round" />
          <circle cx="84" cy="66" r="14" fill="#d9a441" />
          <path d="M84 59v14M79 66h10" stroke="#fffdfb" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case "bell":
      return (
        <svg viewBox="0 0 120 90" role="presentation" focusable="false">
          <circle cx="60" cy="45" r="36" fill="#fbf0d4" />
          <path
            d="M60 24c-10 0-16 7-16 17v9l-5 7h42l-5-7v-9c0-10-6-17-16-17z"
            fill="#b9811a"
          />
          <circle cx="60" cy="66" r="5" fill="#8f3d1d" />
        </svg>
      );
    case "goal":
    default:
      return (
        <svg viewBox="0 0 120 90" role="presentation" focusable="false">
          <circle cx="60" cy="45" r="34" fill="#dcf0ef" />
          <circle cx="60" cy="45" r="22" fill="#fffdfb" stroke="#0e6468" strokeWidth="3" />
          <circle cx="60" cy="45" r="10" fill="#0e6468" />
          <path d="M60 45l26-26" stroke="#b9552f" strokeWidth="3" strokeLinecap="round" />
          <path d="M80 14l8 2-2 8" fill="none" stroke="#b9552f" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
}

type EmptyStateProps = {
  art?: EmptyStateArt;
  title: string;
  description: string;
  actionLabel?: string;
  actionTo?: string;
  onAction?: () => void;
  children?: ReactNode;
  compact?: boolean;
};

export function EmptyState({
  art = "circle",
  title,
  description,
  actionLabel,
  actionTo,
  onAction,
  children,
  compact = false,
}: EmptyStateProps) {
  return (
    <div className={`warm-empty${compact ? " warm-empty--compact" : ""}`}>
      <div className="warm-empty__art" aria-hidden="true">
        <Illustration art={art} />
      </div>
      <strong>{title}</strong>
      <span>{description}</span>
      {children}
      {actionLabel && actionTo ? (
        <Link className="button" to={actionTo}>
          {actionLabel}
        </Link>
      ) : null}
      {actionLabel && !actionTo && onAction ? (
        <button type="button" className="button" onClick={onAction}>
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}

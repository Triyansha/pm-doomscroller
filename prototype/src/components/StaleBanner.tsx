import { useState, type CSSProperties } from 'react';
import { X } from '@phosphor-icons/react';

const STALE_KEY = 'pmds-stale-dismissed';

/** Quiet one-line note when a scheduled run hasn't published (TD §12). Dismissed for the session, per message. */
export function StaleBanner({ message, className = '', style }: { message: string; className?: string; style?: CSSProperties }) {
  const [hidden, setHidden] = useState(() => {
    try {
      return sessionStorage.getItem(STALE_KEY) === message;
    } catch {
      return false;
    }
  });
  if (hidden) return null;
  return (
    <div className={`stale-banner ${className}`} style={style} role="status">
      <span>{message}</span>
      <button
        className="icon-btn"
        aria-label="Dismiss"
        onClick={() => {
          setHidden(true);
          try {
            sessionStorage.setItem(STALE_KEY, message);
          } catch {
            /* storage unavailable: dismissed for this view only */
          }
        }}
      >
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

import React from 'react';

export interface CancelWarningToastProps {
  warning: string | null;
  onDismiss: () => void;
}

export const CancelWarningToast: React.FC<CancelWarningToastProps> = ({ warning, onDismiss }) => {
  if (!warning) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="cancel-warning-toast"
      style={{
        position: 'fixed',
        bottom: '24px',
        right: '24px',
        zIndex: 9999,
        backgroundColor: 'var(--color-warning-bg, #fffbeb)',
        border: '1px solid var(--color-warning-border, #fcd34d)',
        color: 'var(--color-warning-text, #92400e)',
        borderRadius: 'var(--radius-lg)',
        padding: '12px 16px',
        boxShadow: 'var(--shadow-lg)',
        maxWidth: '400px',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: '12px',
        fontSize: 'var(--font-size-xs)',
        lineHeight: 1.4,
      }}
    >
      <span>⚠️ {warning}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss warning"
        style={{
          background: 'transparent',
          border: 'none',
          color: 'inherit',
          cursor: 'pointer',
          fontWeight: 700,
          padding: 0,
          lineHeight: 1,
        }}
      >
        ✕
      </button>
    </div>
  );
};

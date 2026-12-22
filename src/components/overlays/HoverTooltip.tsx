import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface HoverTooltipProps {
  /** Full text to show, e.g. the whole meeting URL. */
  content: string;
  /** The element the tooltip wraps (the chip). */
  children: React.ReactElement;
  /** Test/debug: render the tooltip open on first paint. */
  defaultOpen?: boolean;
  ariaLabel?: string;
}

/**
 * Small shared tooltip that opens immediately on hover or keyboard focus
 * and shows the full (wrapped) URL strictly above or below the anchor so it
 * never overlaps adjacent buttons such as Copy.
 */
export const HoverTooltip: React.FC<HoverTooltipProps> = ({ content, children, defaultOpen = false, ariaLabel = 'Full link' }) => {
  const [open, setOpen] = useState(defaultOpen);
  const anchorRef = useRef<HTMLSpanElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const place = useCallback(() => {
    const anchor = anchorRef.current;
    const panel = panelRef.current;
    if (!anchor || !panel) return;
    const rect = anchor.getBoundingClientRect();
    const panelHeight = panel.getBoundingClientRect().height || 32;
    const gap = 8;
    const spaceAbove = rect.top;
    const top = spaceAbove >= panelHeight + gap
      ? rect.top - panelHeight - gap
      : rect.bottom + gap;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
    panel.style.top = `${Math.max(8, top)}px`;
    panel.style.left = `${Math.max(8, Math.min(rect.left, vw - 376))}px`;
  }, []);

  useEffect(() => {
    if (open && typeof document !== 'undefined') place();
  }, [open, place]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') setOpen(false);
  };

  const panel = open ? (
    <div
      ref={panelRef}
      role="tooltip"
      aria-label={ariaLabel}
      style={{
        position: 'fixed',
        zIndex: 1000,
        maxWidth: '360px',
        wordBreak: 'break-all',
        whiteSpace: 'normal',
        background: 'var(--card-bg-solid, #fff)',
        color: 'var(--color-text-main, #0f172a)',
        border: '1px solid var(--color-border, #cbd5e1)',
        borderRadius: '8px',
        boxShadow: '0 6px 18px rgba(15, 23, 42, 0.18)',
        padding: '6px 10px',
        fontSize: '12px',
        lineHeight: '1.4',
        pointerEvents: 'none',
      }}
    >
      {content}
    </div>
  ) : null;

  return (
    <span
      ref={anchorRef}
      className="hoverTooltipWrap"
      style={{ display: 'inline-flex', alignItems: 'center', position: 'relative', minWidth: 0, maxWidth: '100%' }}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onKeyDown={handleKeyDown}
    >
      {children}
      {panel && typeof document !== 'undefined' && document.body
        ? createPortal(panel, document.body)
        : panel}
    </span>
  );
};

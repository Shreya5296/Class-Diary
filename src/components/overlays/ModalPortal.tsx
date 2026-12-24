import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { acquireBodyScrollLock } from './bodyScrollLock';
import styles from './modalPortal.module.css';

interface StackEntry {
  id: symbol;
  onCloseRef: React.MutableRefObject<(() => void) | undefined>;
  disabledRef: React.MutableRefObject<boolean>;
}

const modalStack: StackEntry[] = [];
let keyListenerBound = false;

function handleGlobalEscape(e: KeyboardEvent): void {
  if (e.key !== 'Escape' || modalStack.length === 0) return;
  const top = modalStack[modalStack.length - 1];
  if (top.disabledRef.current) return;
  e.stopPropagation();
  top.onCloseRef.current?.();
}

function pushStack(entry: StackEntry): () => void {
  modalStack.push(entry);
  if (typeof window !== 'undefined' && !keyListenerBound) {
    window.addEventListener('keydown', handleGlobalEscape);
    keyListenerBound = true;
  }
  return () => {
    const idx = modalStack.findIndex((item) => item.id === entry.id);
    if (idx >= 0) modalStack.splice(idx, 1);
    if (typeof window !== 'undefined' && modalStack.length === 0 && keyListenerBound) {
      window.removeEventListener('keydown', handleGlobalEscape);
      keyListenerBound = false;
    }
  };
}

export interface ModalPortalProps {
  isOpen: boolean;
  onClose?: () => void;
  closeDisabled?: boolean;
  ariaLabelledBy?: string;
  backdropClassName?: string;
  backdropStyle?: React.CSSProperties;
  panelClassName?: string;
  panelStyle?: React.CSSProperties;
  children: React.ReactNode;
}

/**
 * Shared top-level dialog host rendered via a portal into `document.body`.
 * Guarantees high z-index above all page chrome, full-screen dimming backdrop,
 * ref-counted body scroll lock, viewport centering with internal scroll, and
 * stacked Escape / backdrop-click closing.
 */
export const ModalPortal: React.FC<ModalPortalProps> = ({
  isOpen,
  onClose,
  closeDisabled = false,
  ariaLabelledBy,
  backdropClassName,
  backdropStyle,
  panelClassName,
  panelStyle,
  children,
}) => {
  const onCloseRef = useRef(onClose);
  const disabledRef = useRef(closeDisabled);
  onCloseRef.current = onClose;
  disabledRef.current = closeDisabled;

  useEffect(() => {
    if (!isOpen) return;
    const releaseScroll = acquireBodyScrollLock();
    const popEscape = pushStack({ id: Symbol('modal'), onCloseRef, disabledRef });
    return () => {
      popEscape();
      releaseScroll();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const content = (
    <div
      className={`${styles.backdrop} ${backdropClassName || ''}`.trim()}
      style={backdropStyle}
      role="dialog"
      aria-modal="true"
      aria-labelledby={ariaLabelledBy}
      data-modal-portal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget && !disabledRef.current && onCloseRef.current) {
          onCloseRef.current();
        }
      }}
    >
      <div
        className={`${styles.panel} ${panelClassName || ''}`.trim()}
        style={panelStyle}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );

  return typeof document !== 'undefined' && document.body
    ? createPortal(content, document.body)
    : content;
};

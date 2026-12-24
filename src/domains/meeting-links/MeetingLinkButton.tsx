import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { detectMeetingPlatform, MeetingPlatformType } from './platformDetector';
import { CompactMeetingLink } from './CompactMeetingLink';
import styles from './meetingLink.module.css';

interface MeetingLinkButtonProps {
  url?: string | null;
  onCopy?: (url: string) => void;
  onDelete?: () => void | Promise<void>;
  isCopied?: boolean;
  disabled?: boolean;
  compact?: boolean;
}

const VARIANT_BY_PLATFORM: Record<MeetingPlatformType, string> = {
  ZOOM: styles.chipZoom,
  GOOGLE_MEET: styles.chipMeet,
  OTHER: styles.chipNeutral,
};

function selectLinkElement(el: HTMLElement | null) {
  if (!el || typeof window === 'undefined' || typeof document === 'undefined') return;
  try {
    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = window.getSelection();
    if (sel) { sel.removeAllRanges(); sel.addRange(range); }
  } catch {}
}

export const MeetingLinkButton: React.FC<MeetingLinkButtonProps> = ({
  url, onCopy, onDelete, isCopied: parentCopied, disabled = false, compact = false,
}) => {
  const [localCopied, setLocalCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const linkRef = useRef<HTMLAnchorElement>(null);

  const cleanUrl = (url || '').trim();
  if (!cleanUrl || cleanUrl === '-' || cleanUrl === '—') return null;

  const platformInfo = detectMeetingPlatform(cleanUrl);
  const platform: MeetingPlatformType = platformInfo?.platform || 'OTHER';
  const variantClass = VARIANT_BY_PLATFORM[platform];
  const isCopied = parentCopied !== undefined ? parentCopied : localCopied;

  const handleCopyClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setCopyError(null);
    try {
      if (!navigator?.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(cleanUrl);
      setLocalCopied(true);
      setTimeout(() => setLocalCopied(false), 2000);
      if (onCopy) onCopy(cleanUrl);
    } catch {
      setLocalCopied(false);
      setCopyError('Copy failed — link selected');
      selectLinkElement(linkRef.current);
      setTimeout(() => setCopyError(null), 4000);
    }
  };

  const handleDeleteClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled || isDeleting || !onDelete) return;
    setIsDeleting(true);
    try { await onDelete(); } finally { setIsDeleting(false); }
  };

  const toast = (localCopied || copyError) ? (
    <div role={copyError ? 'alert' : 'status'} aria-live="polite" className={`${styles.copyToast} ${copyError ? styles.copyToastErr : styles.copyToastOk}`}>
      {copyError ? 'Could not copy meeting link. Link text selected — copy manually.' : 'Meeting link copied'}
    </div>
  ) : null;
  const toastNode = toast && typeof document !== 'undefined' && document.body ? createPortal(toast, document.body) : toast;

  if (compact) {
    return (
      <>
        <CompactMeetingLink cleanUrl={cleanUrl} platform={platform} variantClass={variantClass} isCopied={isCopied} copyError={copyError} linkRef={linkRef} onCopyClick={handleCopyClick} />
        {toastNode}
      </>
    );
  }

  return (
    <div title={cleanUrl} tabIndex={0} role="group" aria-label={`Meeting link for ${platform}`} className={`${styles.fullCard} ${variantClass}`}>
      <a ref={linkRef} href={cleanUrl} target="_blank" rel="noopener noreferrer" title={cleanUrl} onClick={(e) => e.stopPropagation()} className={styles.fullUrl}>
        {cleanUrl}
      </a>
      <div className={styles.fullActions}>
        <a href={cleanUrl} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} aria-label="Open meeting link in new tab" className={styles.fullActionBtn}>
          Open ↗
        </a>
        <button type="button" onClick={handleCopyClick} aria-label="Copy meeting link" className={styles.fullActionBtn}>
          {isCopied ? 'Copied' : 'Copy'}
        </button>
        {onDelete && (
          <button type="button" onClick={handleDeleteClick} disabled={disabled || isDeleting} aria-label="Delete meeting link" className={styles.fullDeleteBtn}>
            {isDeleting ? 'Deleting…' : 'Delete'}
          </button>
        )}
      </div>
      {copyError && <span role="alert" className={styles.copyErrText}>{copyError}</span>}
      {toastNode}
    </div>
  );
};

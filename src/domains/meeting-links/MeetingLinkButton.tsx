import React, { useState } from 'react';
import { detectMeetingPlatform, MeetingPlatformType } from './platformDetector';
import { CompactMeetingLink } from './CompactMeetingLink';
import styles from './meetingLink.module.css';

export interface MeetingLinkButtonProps {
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

export const MeetingLinkButton: React.FC<MeetingLinkButtonProps> = ({
  url, onCopy, onDelete, isCopied: parentCopied, disabled = false, compact = false,
}) => {
  const [localCopied, setLocalCopied] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const cleanUrl = (url || '').trim();
  if (!cleanUrl || cleanUrl === '-' || cleanUrl === '—') return null;

  const platformInfo = detectMeetingPlatform(cleanUrl);
  const platform: MeetingPlatformType = platformInfo?.platform || 'OTHER';
  const variantClass = VARIANT_BY_PLATFORM[platform];
  const isCopied = parentCopied !== undefined ? parentCopied : localCopied;

  const handleCopyClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (navigator?.clipboard?.writeText) navigator.clipboard.writeText(cleanUrl).catch(() => {});
    setLocalCopied(true);
    setTimeout(() => setLocalCopied(false), 2000);
    if (onCopy) onCopy(cleanUrl);
  };

  const handleDeleteClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled || isDeleting || !onDelete) return;
    setIsDeleting(true);
    try { await onDelete(); } finally { setIsDeleting(false); }
  };

  if (compact) {
    return (
      <CompactMeetingLink
        cleanUrl={cleanUrl}
        platform={platform}
        variantClass={variantClass}
        isCopied={isCopied}
        onCopyClick={handleCopyClick}
      />
    );
  }

  return (
    <div
      title={cleanUrl}
      tabIndex={0}
      role="group"
      aria-label={`Meeting link for ${platform}`}
      className={`${styles.fullCard} ${variantClass}`}
    >
      <a
        href={cleanUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        className={styles.fullUrl}
      >
        {isCopied ? '✓ Copied!' : cleanUrl}
      </a>

      <div className={styles.fullActions}>
        <a
          href={cleanUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          aria-label="Open meeting link in new tab"
          className={styles.fullActionBtn}
        >
          Open ↗
        </a>
        <button
          type="button"
          onClick={handleCopyClick}
          aria-label="Copy meeting link"
          className={styles.fullActionBtn}
        >
          {isCopied ? 'Copied!' : 'Copy'}
        </button>
        {onDelete && (
          <button
            type="button"
            onClick={handleDeleteClick}
            disabled={disabled || isDeleting}
            aria-label="Delete meeting link"
            className={styles.fullDeleteBtn}
          >
            {isDeleting ? 'Deleting…' : 'Delete'}
          </button>
        )}
      </div>
    </div>
  );
};

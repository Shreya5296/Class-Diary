import React from 'react';
import styles from './meetingLink.module.css';

export interface CompactMeetingLinkProps {
  cleanUrl: string;
  platform: string;
  isCopied: boolean;
  onCopyClick: (e: React.MouseEvent) => void;
}

export const CompactMeetingLink: React.FC<CompactMeetingLinkProps> = ({
  cleanUrl,
  platform,
  isCopied,
  onCopyClick,
}) => {
  return (
    <div
      title={cleanUrl}
      role="group"
      aria-label={`Meeting link for ${platform}`}
      className={styles.compactWrap}
      onClick={(e) => e.stopPropagation()}
    >
      <a
        href={cleanUrl}
        target="_blank"
        rel="noopener noreferrer"
        title={cleanUrl}
        onClick={(e) => e.stopPropagation()}
        className={styles.compactChip}
      >
        {cleanUrl.replace(/^https?:\/\//i, '')}
      </a>
      <button
        type="button"
        onClick={onCopyClick}
        aria-label="Copy meeting link"
        className={`${styles.copyBtn} ${isCopied ? styles.copyBtnCopied : ''}`.trim()}
      >
        {isCopied ? '✓ Copied' : 'Copy'}
      </button>
    </div>
  );
};

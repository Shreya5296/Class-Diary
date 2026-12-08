import React from 'react';
import styles from './meetingLink.module.css';
import { HoverTooltip } from '../../components/overlays/HoverTooltip';

export interface CompactMeetingLinkProps {
  cleanUrl: string;
  platform: string;
  variantClass: string;
  isCopied: boolean;
  onCopyClick: (e: React.MouseEvent) => void;
}

export const CompactMeetingLink: React.FC<CompactMeetingLinkProps> = ({
  cleanUrl,
  platform,
  variantClass,
  isCopied,
  onCopyClick,
}) => {
  return (
    <HoverTooltip content={cleanUrl} ariaLabel={`Full ${platform} meeting link`}>
      <div
        role="group"
        aria-label={`Meeting link for ${platform}`}
        className={styles.compactWrap}
        onClick={(e) => e.stopPropagation()}
      >
        <a
          href={cleanUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className={`${styles.compactChip} ${variantClass}`.trim()}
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
    </HoverTooltip>
  );
};

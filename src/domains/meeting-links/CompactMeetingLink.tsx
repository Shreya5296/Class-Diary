import React from 'react';
import styles from './meetingLink.module.css';
import { HoverTooltip } from '../../components/overlays/HoverTooltip';

interface CompactMeetingLinkProps {
  cleanUrl: string;
  platform: string;
  variantClass: string;
  isCopied: boolean;
  copyError?: string | null;
  linkRef?: React.RefObject<HTMLAnchorElement>;
  onCopyClick: (e: React.MouseEvent) => void;
}

export const CompactMeetingLink: React.FC<CompactMeetingLinkProps> = ({
  cleanUrl,
  platform,
  variantClass,
  isCopied,
  copyError,
  linkRef,
  onCopyClick,
}) => {
  return (
    <div
      role="group"
      aria-label={`Meeting link for ${platform}`}
      className={styles.compactWrap}
      onClick={(e) => e.stopPropagation()}
    >
      <HoverTooltip content={cleanUrl} ariaLabel={`Full ${platform} meeting link`}>
        <a
          ref={linkRef}
          href={cleanUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className={`${styles.compactChip} ${variantClass}`.trim()}
        >
          {cleanUrl.replace(/^https?:\/\//i, '')}
        </a>
      </HoverTooltip>
      <button
        type="button"
        onClick={onCopyClick}
        aria-label="Copy meeting link"
        className={`${styles.copyBtn} ${isCopied ? styles.copyBtnCopied : ''}`.trim()}
      >
        {isCopied ? 'Copied' : 'Copy'}
      </button>
      {copyError && <span role="alert" className={styles.copyErrText}>{copyError}</span>}
    </div>
  );
};

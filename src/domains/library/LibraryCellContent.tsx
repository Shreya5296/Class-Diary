import React from 'react';
import { parseLibraryCellLink } from './libraryLinkUtils';
import { LibraryCell } from './libraryTypes';
import styles from './libraryPage.module.css';

interface LibraryCellContentProps {
  value: LibraryCell | undefined;
  headerName?: string;
  linkUrl?: string | null;
}

export const LibraryCellContent: React.FC<LibraryCellContentProps> = ({
  value,
  headerName,
  linkUrl,
}) => {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'number') {
    const str = String(value);
    return (
      <span className={styles.cellText} title={headerName ? `${headerName}: ${str}` : str}>
        {str}
      </span>
    );
  }
  const link = parseLibraryCellLink(value);
  if (link) {
    return (
      <a
        href={link.href}
        target="_blank"
        rel="noopener noreferrer"
        className={styles.linkChip}
        data-link-kind={link.label.toLowerCase()}
        title={`Open ${link.label}`}
        aria-label={`Open ${link.label}`}
      >
        {link.label}
      </a>
    );
  }
  if (linkUrl) {
    return (
      <a
        href={linkUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={styles.lessonLink}
        title={headerName ? `${headerName}: ${value}` : value}
      >
        {value}
      </a>
    );
  }
  return (
    <span className={styles.cellText} title={headerName ? `${headerName}: ${value}` : value}>
      {value}
    </span>
  );
};

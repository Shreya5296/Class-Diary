import React from 'react';
import { PencilIcon } from '../../components/icons/ActionIcons';
import { mapRowToLessonCard } from './libraryCardMapper';
import { LibraryCell } from './libraryTypes';
import styles from './libraryPage.module.css';

interface LibraryLessonCardProps {
  headers: string[];
  row: LibraryCell[];
  links?: (string | null)[];
  tabBadge?: string;
  onEdit?: () => void;
}

export const LibraryLessonCard: React.FC<LibraryLessonCardProps> = ({
  headers,
  row,
  links,
  tabBadge,
  onEdit,
}) => {
  const mapped = mapRowToLessonCard(headers, row, links);

  return (
    <article className={styles.lessonCard}>
      <div className={styles.lessonMain}>
        <div className={styles.lessonTitleRow}>
          {tabBadge && <span className={styles.tabBadge}>{tabBadge}</span>}
          {mapped.titleLink ? (
            <a
              href={mapped.titleLink}
              target="_blank"
              rel="noopener noreferrer"
              className={`${styles.lessonTitle} ${styles.lessonLink}`}
            >
              {mapped.title || 'Untitled lesson'}
            </a>
          ) : (
            <span className={styles.lessonTitle}>{mapped.title || 'Untitled lesson'}</span>
          )}
        </div>
        {mapped.metaLine && <p className={styles.lessonMeta}>{mapped.metaLine}</p>}
      </div>

      {(mapped.linkChips.length > 0 || onEdit) && (
        <div className={styles.lessonActions}>
          {mapped.linkChips.map((chip, idx) => (
            <a
              key={`${chip.href}-${idx}`}
              href={chip.href}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.linkChip}
              data-link-kind={chip.linkKind}
              title={chip.header ? `${chip.header}: Open ${chip.originalLabel}` : `Open ${chip.originalLabel}`}
              aria-label={`Open ${chip.label}`}
            >
              {chip.label}
            </a>
          ))}
          {onEdit && (
            <button
              type="button"
              className={styles.editRowBtn}
              onClick={onEdit}
              aria-label="Edit lesson"
              title="Edit lesson"
            >
              <PencilIcon size={14} />
            </button>
          )}
        </div>
      )}
    </article>
  );
};

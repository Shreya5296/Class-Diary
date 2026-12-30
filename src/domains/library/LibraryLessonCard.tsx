import React from 'react';
import { PencilIcon } from '../../components/icons/ActionIcons';
import { mapRowToLessonCard, MappedLinkChip } from './libraryCardMapper';
import { LibraryCell } from './libraryTypes';
import styles from './libraryPage.module.css';

interface LibraryLessonCardProps {
  headers: string[];
  row: LibraryCell[];
  links?: (string | null)[];
  tabBadge?: string;
  onEdit?: () => void;
}

const renderChip = (chip: MappedLinkChip, key: string) => (
  <a
    key={key}
    href={chip.href}
    target="_blank"
    rel="noopener noreferrer"
    className={styles.linkChip}
    data-link-kind={chip.linkKind}
    data-chip-role={chip.chipRole}
    title={chip.header ? `${chip.header}: Open ${chip.originalLabel}` : `Open ${chip.originalLabel}`}
    aria-label={`Open ${chip.label}`}
  >
    {chip.label}
  </a>
);

export const LibraryLessonCard: React.FC<LibraryLessonCardProps> = ({
  headers,
  row,
  links,
  tabBadge,
  onEdit,
}) => {
  const mapped = mapRowToLessonCard(headers, row, links);
  const deckChips = mapped.linkChips.filter((c) => c.chipRole === 'deck');
  const otherChips = mapped.linkChips.filter((c) => c.chipRole !== 'deck');
  const primaryDeck = deckChips[0] ?? null;
  const hwChips = otherChips.filter((c) => c.chipRole === 'homework');
  const extraChips = [...deckChips.slice(1), ...otherChips.filter((c) => c.chipRole !== 'homework')];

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

      <div className={styles.lessonActions}>
        <div className={styles.deckSlot}>
          {primaryDeck && renderChip(primaryDeck, `${primaryDeck.href}-deck`)}
          {extraChips.map((chip, idx) => renderChip(chip, `${chip.href}-extra-${idx}`))}
        </div>
        <div className={styles.otherChipsSlot}>
          {hwChips.map((chip, idx) => renderChip(chip, `${chip.href}-${idx}`))}
        </div>
        <div className={styles.editSlot}>
          {onEdit && (
            <button
              type="button"
              className={styles.editRowBtn}
              onClick={onEdit}
              aria-label="Edit lesson"
            >
              <PencilIcon size={14} />
            </button>
          )}
        </div>
      </div>
    </article>
  );
};

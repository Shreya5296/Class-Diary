import React from 'react';
import { CalendarIcon } from '../../components/icons/NavIcons';
import { SkeletonText } from '../../components/feedback/SkeletonPrimitives';
import { formatEmptyStateDate } from './scheduleDateNavigation';
import { UpcomingPreviewItem } from './upcomingPreview';
import styles from './todayClassesSection.module.css';

interface TodayScheduleEmptyStateProps {
  isToday: boolean;
  currentDateKey: string;
  isStaleButUsable: boolean;
  upcomingPreviews: UpcomingPreviewItem[];
  previewLoading?: boolean;
}

export const TodayScheduleEmptyState: React.FC<TodayScheduleEmptyStateProps> = ({
  isToday,
  currentDateKey,
  isStaleButUsable,
  upcomingPreviews,
  previewLoading = false,
}) => {
  const emptyBase = isToday ? 'No classes scheduled for today' : `No classes scheduled for ${formatEmptyStateDate(currentDateKey)}`;
  const emptyText = isStaleButUsable ? `${emptyBase} — external calendar may be behind.` : `${emptyBase}.`;

  return (
    <div className={styles.emptyWrap}>
      <div className={styles.emptyState}>
        <div className={styles.emptyIconCircle}><CalendarIcon size={14} /></div>
        <span className={styles.emptyText}>{emptyText}</span>
      </div>
      {previewLoading ? (
        <div className={styles.upcomingPreviewList} aria-busy="true" aria-label="Loading upcoming classes">
          <SkeletonText width="78%" />
          <SkeletonText width="72%" />
          <SkeletonText width="66%" />
        </div>
      ) : upcomingPreviews.length > 0 && (
        <ul className={styles.upcomingPreviewList} aria-label="Upcoming classes">
          {upcomingPreviews.map((item) => (
            <li key={item.key} className={styles.upcomingPreviewItem}>{item.label}</li>
          ))}
        </ul>
      )}
    </div>
  );
};

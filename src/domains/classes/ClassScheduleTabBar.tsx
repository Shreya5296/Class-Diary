import React from 'react';
import styles from './classSchedule.module.css';

export interface ClassScheduleTabBarProps {
  activeTab: 'upcoming' | 'past';
  loading: boolean;
  upcomingCount: number;
  pastCount: number;
  hasPastLoaded: boolean;
  toolbarRight?: React.ReactNode;
  onTabChange: (tab: 'upcoming' | 'past') => void;
}

export const ClassScheduleTabBar: React.FC<ClassScheduleTabBarProps> = ({
  activeTab,
  loading,
  upcomingCount,
  pastCount,
  hasPastLoaded,
  toolbarRight,
  onTabChange,
}) => (
  <div className={styles.singleToolbar} data-doodle-avoid="true">
    <div className={styles.tabBar} role="tablist" aria-label="Class schedule views">
      <button
        type="button" role="tab" aria-selected={activeTab === 'upcoming'}
        className={`${styles.tabButton} ${activeTab === 'upcoming' ? styles.tabButtonActive : ''}`}
        onClick={() => onTabChange('upcoming')}
      >
        <span>Upcoming Classes</span>
        <span className={styles.badge}>{loading ? '-' : upcomingCount}</span>
      </button>
      <button
        type="button" role="tab" aria-selected={activeTab === 'past'}
        className={`${styles.tabButton} ${activeTab === 'past' ? styles.tabButtonActive : ''}`}
        onClick={() => onTabChange('past')}
      >
        <span>Past Classes</span>
        <span className={styles.badge}>{loading && !hasPastLoaded ? '-' : pastCount}</span>
      </button>
    </div>
    <div className={styles.flexibleSpacer} />
    {toolbarRight && <div className={styles.toolbarControls}>{toolbarRight}</div>}
  </div>
);

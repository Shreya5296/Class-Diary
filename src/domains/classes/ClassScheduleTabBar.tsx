import React from 'react';
import { MonthFilterOption } from './pastClassFilters';
import formStyles from '../../components/forms/forms.module.css';
import styles from './classSchedule.module.css';

export interface ClassScheduleTabBarProps {
  activeTab: 'upcoming' | 'past';
  loading: boolean;
  upcomingCount: number;
  pastCount: number;
  hasPastLoaded: boolean;
  toolbarRight?: React.ReactNode;
  monthFilter?: {
    value: string;
    options: MonthFilterOption[];
    onChange: (val: string) => void;
  };
  onTabChange: (tab: 'upcoming' | 'past') => void;
}

export const ClassScheduleTabBar: React.FC<ClassScheduleTabBarProps> = ({
  activeTab,
  loading,
  upcomingCount,
  pastCount,
  hasPastLoaded,
  toolbarRight,
  monthFilter,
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
    {(toolbarRight || (activeTab === 'past' && monthFilter)) && (
      <div className={styles.toolbarControls}>
        {activeTab === 'past' && monthFilter && (
          <select
            id="filter-past-month"
            className={`${formStyles.select} ${styles.monthFilterSelect}`}
            value={monthFilter.value}
            onChange={(e) => monthFilter.onChange(e.target.value)}
            aria-label="Filter past classes by month"
          >
            <option value="">All months</option>
            {monthFilter.options.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        )}
        {toolbarRight}
      </div>
    )}
  </div>
);

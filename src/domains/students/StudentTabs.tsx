import React from 'react';
import { StudentStatusTab } from './studentStatusClassifier';
import styles from './studentsPage.module.css';

export interface StudentTabsProps {
  activeTab: StudentStatusTab;
  allCount: number;
  activeCount: number;
  inactiveCount: number;
  holdCount?: number;
  onTabChange: (tab: StudentStatusTab) => void;
  style?: React.CSSProperties;
}

export const StudentTabs: React.FC<StudentTabsProps> = ({
  activeTab,
  allCount,
  activeCount,
  inactiveCount,
  holdCount = 0,
  onTabChange,
  style,
}) => {
  const tabClass = (isSel: boolean) => `${styles.tabBtn} ${isSel ? styles.tabBtnActive : ''}`.trim();

  return (
    <div role="tablist" aria-label="Student directory tabs" className={styles.tabList} style={style}>
      <button
        type="button"
        role="tab"
        id="student-tab-active"
        aria-selected={activeTab === 'ACTIVE'}
        aria-controls="student-panel-active"
        tabIndex={activeTab === 'ACTIVE' ? 0 : -1}
        onClick={() => onTabChange('ACTIVE')}
        className={tabClass(activeTab === 'ACTIVE')}
      >
        Active <span className={styles.tabCount}>{activeCount}</span>
      </button>

      <button
        type="button"
        role="tab"
        id="student-tab-inactive"
        aria-selected={activeTab === 'INACTIVE'}
        aria-controls="student-panel-inactive"
        tabIndex={activeTab === 'INACTIVE' ? 0 : -1}
        onClick={() => onTabChange('INACTIVE')}
        className={tabClass(activeTab === 'INACTIVE')}
      >
        Inactive <span className={styles.tabCount}>{inactiveCount}</span>
      </button>

      <button
        type="button"
        role="tab"
        id="student-tab-all"
        aria-selected={activeTab === 'ALL'}
        aria-controls="student-panel-all"
        tabIndex={activeTab === 'ALL' ? 0 : -1}
        onClick={() => onTabChange('ALL')}
        className={tabClass(activeTab === 'ALL')}
      >
        All Students <span className={styles.tabCount}>{allCount}</span>
      </button>

      {holdCount > 0 && (
        <span data-testid="student-hold-count" className={styles.holdCount}>
          {holdCount} on hold
        </span>
      )}
    </div>
  );
};

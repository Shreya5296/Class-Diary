import React from 'react';
import { Button } from '../../components/buttons/Button';
import { LibraryTab } from './libraryTypes';
import styles from './libraryPage.module.css';

interface LibraryTabsProps {
  tabs: LibraryTab[];
  activeTab: string;
  onSelectTab: (name: string) => void;
  onAddSubject?: () => void;
}

export const LibraryTabs: React.FC<LibraryTabsProps> = ({
  tabs,
  activeTab,
  onSelectTab,
  onAddSubject,
}) => {
  return (
    <div className={styles.tabStripRow}>
      <div role="tablist" aria-label="Library tabs" className={styles.tabList}>
        {tabs.map((tab) => {
          const isActive = tab.name === activeTab;
          const btnClass = `${styles.tabBtn} ${isActive ? styles.tabBtnActive : ''}`.trim();
          return (
            <button
              key={tab.name}
              type="button"
              role="tab"
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              className={btnClass}
              onClick={() => onSelectTab(tab.name)}
            >
              <span>{tab.name}</span>
              <span className={styles.tabCount}>{tab.row_count.toLocaleString()}</span>
            </button>
          );
        })}
      </div>
      {onAddSubject && (
        <div className={styles.addSubjectWrap}>
          <Button variant="outline" size="sm" onClick={onAddSubject}>
            + Add subject
          </Button>
        </div>
      )}
    </div>
  );
};
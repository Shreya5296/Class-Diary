import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../../components/buttons/Button';
import { LibraryTab } from './libraryTypes';
import styles from './libraryPage.module.css';

export interface LibraryTabState {
  count: number;
  disabled: boolean;
}

interface LibraryTabsProps {
  tabs: LibraryTab[];
  activeTab: string;
  tabStates?: Record<string, LibraryTabState>;
  onSelectTab: (name: string) => void;
  onAddSubject?: () => void;
}

export const LibraryTabs: React.FC<LibraryTabsProps> = ({
  tabs,
  activeTab,
  tabStates,
  onSelectTab,
  onAddSubject,
}) => {
  const listRef = useRef<HTMLDivElement | null>(null);
  const [fade, setFade] = useState({ left: false, right: false });

  const updateFade = useCallback(() => {
    const el = listRef.current;
    if (!el || typeof el.scrollWidth !== 'number') return;
    const left = el.scrollLeft > 2;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setFade((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);

  useEffect(() => {
    updateFade();
    const el = listRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateFade);
    observer.observe(el);
    return () => observer.disconnect();
  }, [tabs, updateFade]);

  const fadeClass = fade.left && fade.right
    ? styles.tabListFadeBoth
    : fade.left
      ? styles.tabListFadeLeft
      : fade.right
        ? styles.tabListFadeRight
        : '';

  return (
    <div className={styles.tabStripRow}>
      <div
        ref={listRef}
        role="tablist"
        aria-label="Library tabs"
        className={`${styles.tabList} ${fadeClass}`.trim()}
        onScroll={updateFade}
      >
        {tabs.map((tab) => {
          const isActive = tab.name === activeTab;
          const state = tabStates?.[tab.name];
          const isDisabled = Boolean(state?.disabled);
          const count = state ? state.count : tab.row_count;
          const btnClass = `${styles.tabBtn} ${isActive ? styles.tabBtnActive : ''} ${isDisabled ? styles.tabBtnDisabled : ''}`.trim();
          return (
            <button
              key={tab.name}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-disabled={isDisabled || undefined}
              disabled={isDisabled}
              tabIndex={isActive && !isDisabled ? 0 : -1}
              className={btnClass}
              onClick={() => { if (!isDisabled) onSelectTab(tab.name); }}
            >
              <span>{tab.name}</span>
              <span className={styles.tabCount}>{count.toLocaleString()}</span>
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
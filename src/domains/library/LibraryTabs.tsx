import React, { useCallback, useEffect, useRef, useState } from 'react';
import { measureTabStripFade, TabStripFade } from './librarySubjectNarrowing';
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
}

export const LibraryTabs: React.FC<LibraryTabsProps> = ({ tabs, activeTab, tabStates, onSelectTab }) => {
  const listRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const [fade, setFade] = useState<TabStripFade>({
    left: false, right: false, leftPx: 56, rightPx: 56, leftTransparentPx: 0, rightTransparentPx: 0,
  });

  const measureFade = useCallback(() => {
    const el = listRef.current;
    if (!el || typeof el.scrollWidth !== 'number') return;
    const next = measureTabStripFade(el);
    setFade((prev) =>
      prev.left === next.left &&
      prev.right === next.right &&
      prev.leftPx === next.leftPx &&
      prev.rightPx === next.rightPx &&
      prev.leftTransparentPx === next.leftTransparentPx &&
      prev.rightTransparentPx === next.rightTransparentPx
        ? prev
        : next
    );
  }, []);

  const scheduleFadeUpdate = useCallback(() => {
    if (typeof requestAnimationFrame !== 'function') { measureFade(); return; }
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => { rafRef.current = null; measureFade(); });
  }, [measureFade]);

  useEffect(() => {
    measureFade();
    const el = listRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(scheduleFadeUpdate);
    observer.observe(el);
    for (let i = 0; i < el.children.length; i++) observer.observe(el.children[i]);
    return () => {
      observer.disconnect();
      if (rafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [tabs, tabStates, measureFade, scheduleFadeUpdate]);

  const centerActiveTab = useCallback(() => {
    const el = listRef.current;
    if (!el || typeof el.querySelector !== 'function') return;
    if (tabs.length > 0 && activeTab === tabs[0].name) {
      if (typeof el.scrollTo === 'function') el.scrollTo({ left: 0, behavior: 'auto' });
      else el.scrollLeft = 0;
      scheduleFadeUpdate();
      return;
    }
    const activeBtn = el.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (!activeBtn) { scheduleFadeUpdate(); return; }
    if (el.clientWidth > 0 && activeBtn.offsetWidth > 0) {
      const targetLeft = activeBtn.offsetLeft - (el.clientWidth - activeBtn.offsetWidth) / 2;
      const clamped = Math.max(0, Math.min(targetLeft, Math.max(0, el.scrollWidth - el.clientWidth)));
      if (typeof el.scrollTo === 'function') el.scrollTo({ left: clamped, behavior: 'auto' });
      else el.scrollLeft = clamped;
    }
    scheduleFadeUpdate();
  }, [tabs, activeTab, scheduleFadeUpdate]);

  useEffect(() => {
    centerActiveTab();
    if (typeof requestAnimationFrame !== 'function') return;
    const id = requestAnimationFrame(centerActiveTab);
    return () => { if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id); };
  }, [activeTab, tabs, centerActiveTab]);

  const fadeClass = fade.left && fade.right ? styles.tabListFadeBoth
    : fade.left ? styles.tabListFadeLeft : fade.right ? styles.tabListFadeRight : '';

  const scrollByStep = useCallback((direction: -1 | 1) => {
    const el = listRef.current;
    if (el && typeof el.scrollBy === 'function') el.scrollBy({ left: direction * 160, behavior: 'smooth' });
  }, []);

  return (
    <div className={styles.tabStripRow}>
      <button
        type="button" className={`${styles.tabScrollBtn} ${styles.tabScrollBtnLeft} ${!fade.left ? styles.tabScrollBtnHidden : ''}`.trim()}
        aria-label="Scroll tabs left" aria-hidden={!fade.left || undefined} tabIndex={fade.left ? 0 : -1}
        disabled={!fade.left} onClick={() => scrollByStep(-1)}
      >‹</button>
      <div
        ref={listRef} role="tablist" aria-label="Library tabs"
        className={`${styles.tabList} ${fadeClass}`.trim()}
        style={{
          '--lib-tab-fade-left': `${fade.leftPx}px`,
          '--lib-tab-fade-left-transparent': `${fade.leftTransparentPx ?? 0}px`,
          '--lib-tab-fade-right': `${fade.rightPx}px`,
          '--lib-tab-fade-right-transparent': `${fade.rightTransparentPx ?? 0}px`,
        } as React.CSSProperties}
        onScroll={scheduleFadeUpdate}
      >
        {tabs.map((tab) => {
          const isActive = tab.name === activeTab;
          const state = tabStates?.[tab.name];
          const isDisabled = Boolean(state?.disabled);
          const count = state ? state.count : tab.row_count;
          const btnClass = `${styles.tabBtn} ${isActive ? styles.tabBtnActive : ''} ${isDisabled ? styles.tabBtnDisabled : ''}`.trim();
          return (
            <button
              key={tab.name} type="button" role="tab" aria-selected={isActive}
              aria-disabled={isDisabled || undefined} disabled={isDisabled}
              tabIndex={isActive && !isDisabled ? 0 : -1} className={btnClass}
              onClick={() => { if (!isDisabled) onSelectTab(tab.name); }}
            >
              <span>{tab.name}</span>
              <span className={styles.tabCount}>{count.toLocaleString()}</span>
            </button>
          );
        })}
      </div>
      <button
        type="button" className={`${styles.tabScrollBtn} ${!fade.right ? styles.tabScrollBtnHidden : ''}`.trim()}
        aria-label="Scroll tabs right" aria-hidden={!fade.right || undefined} tabIndex={fade.right ? 0 : -1}
        disabled={!fade.right} onClick={() => scrollByStep(1)}
      >›</button>
    </div>
  );
};
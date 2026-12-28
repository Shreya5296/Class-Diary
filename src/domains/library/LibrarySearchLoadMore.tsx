import React from 'react';
import styles from './libraryPage.module.css';

interface LibrarySearchLoadMoreProps {
  loadedCount: number;
  totalMatches: number;
  loading: boolean;
  onLoadMore: () => void;
}

export const LibrarySearchLoadMore: React.FC<LibrarySearchLoadMoreProps> = ({
  loadedCount,
  totalMatches,
  loading,
  onLoadMore,
}) => {
  const remaining = totalMatches - loadedCount;
  if (remaining <= 0) return null;

  const label = loading
    ? 'Loading...'
    : remaining === 1
      ? 'Show 1 more match'
      : `Show ${remaining.toLocaleString()} more matches`;

  return (
    <div className={styles.loadMoreWrap}>
      <button
        type="button"
        className={styles.pageBtn}
        disabled={loading}
        onClick={onLoadMore}
      >
        {label}
      </button>
    </div>
  );
};

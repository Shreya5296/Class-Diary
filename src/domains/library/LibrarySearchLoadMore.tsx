import React from 'react';
import { Button } from '../../components/buttons/Button';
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

  return (
    <div className={styles.loadMoreWrap}>
      <Button
        variant="outline"
        isLoading={loading}
        loadingText="Loading..."
        onClick={onLoadMore}
      >
        Show all {totalMatches.toLocaleString()} matches
      </Button>
    </div>
  );
};

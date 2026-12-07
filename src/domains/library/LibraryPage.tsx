import React from 'react';
import { usePageTitle } from '../../hooks/usePageTitle';
import { PageHeader } from '../../layout/PageHeader';
import { LibraryIcon } from '../../components/icons/NavIcons';
import styles from './libraryPage.module.css';

export const LibraryPage: React.FC = () => {
  usePageTitle('Library');

  return (
    <div className={styles.page}>
      <PageHeader title="Library" subtitle="Your teaching resources will live here." />
      <section className={styles.card} data-glass-card="true" data-card-tint="blue" aria-label="Library">
        <div className={styles.emptyState}>
          <div className={styles.iconCircle}>
            <LibraryIcon size={24} />
          </div>
          <h2 className={styles.emptyTitle}>Library</h2>
          <p className={styles.emptyText}>Nothing here yet.</p>
        </div>
      </section>
    </div>
  );
};

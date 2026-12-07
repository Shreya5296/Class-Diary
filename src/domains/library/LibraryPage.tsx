import React from 'react';
import { usePageTitle } from '../../hooks/usePageTitle';
import { PageHeader } from '../../layout/PageHeader';
import { LibraryIcon } from '../../components/icons/NavIcons';
import { PageDoodles } from '../../components/decor/PageDoodles';
import doodleStyles from '../../components/decor/pageDoodles.module.css';
import styles from './libraryPage.module.css';

export const LibraryPage: React.FC = () => {
  usePageTitle('Library');

  return (
    <div className={doodleStyles.pageHost}>
      <PageDoodles />
      <div className={`${styles.page} ${doodleStyles.foreground}`}>
        <PageHeader title="Library" subtitle="Your teaching resources will live here." />
        <section className={styles.card} data-glass-card="true" data-card-tint="blue" data-doodle-avoid="true" aria-label="Library">
          <div className={styles.emptyState}>
            <div className={styles.iconCircle}>
              <LibraryIcon size={24} />
            </div>
            <h2 className={styles.emptyTitle}>Library</h2>
            <p className={styles.emptyText}>Nothing here yet.</p>
          </div>
        </section>
      </div>
    </div>
  );
};

import React from 'react';
import { SkeletonBone, SkeletonText, SkeletonTitle, SkeletonCircle } from '../../components/feedback/SkeletonPrimitives';
import styles from './studentPortal.module.css';
import welcomeStyles from './studentWelcomeCard.module.css';

const ClassesRowSkeleton: React.FC = () => (
  <div className={styles.listItem}>
    <div className={styles.rowMain}>
      <div className={styles.rowHeaderLine}>
        <SkeletonText width="180px" height="16px" />
      </div>
      <SkeletonText width="140px" height="13px" />
    </div>
    <div className={styles.rowActions}>
      <SkeletonBone width={92} height={30} style={{ borderRadius: 'var(--radius-md)' }} />
      <SkeletonBone width={76} height={22} style={{ borderRadius: '999px' }} />
    </div>
  </div>
);

export const StudentPortalHomeSkeleton: React.FC = () => (
  <div className={styles.homeGrid} aria-busy="true" aria-label="Loading student portal home">
    <div className={styles.homeLeftCol}>
      <div className={welcomeStyles.welcomeCard} data-glass-card="true" data-card-tint="blue">
        <div className={welcomeStyles.welcomeBody}>
          <SkeletonCircle size={88} />
          <div className={welcomeStyles.contentColumn}>
            <SkeletonTitle width="220px" height="26px" />
            <SkeletonText width="175px" height="14px" />
          </div>
        </div>
      </div>

      <section className={styles.card} aria-label="Loading My Details">
        <SkeletonBone width="96px" height="16px" />
        <div className={styles.row}><SkeletonText width="44px" height="14px" /><SkeletonText width="120px" height="14px" /></div>
        <div className={styles.row}><SkeletonText width="54px" height="14px" /><SkeletonText width="90px" height="14px" /></div>
      </section>

      <section className={styles.card} aria-label="Loading Package & Classes">
        <SkeletonBone width="140px" height="16px" />
        <div className={styles.row}><SkeletonText width="110px" height="14px" /><SkeletonText width="60px" height="14px" /></div>
        <div className={styles.row}><SkeletonText width="118px" height="14px" /><SkeletonText width="32px" height="14px" /></div>
        <div className={styles.row}><SkeletonText width="90px" height="14px" /><SkeletonText width="84px" height="14px" /></div>
        <div className={styles.row}><SkeletonText width="84px" height="14px" /><SkeletonText width="84px" height="14px" /></div>
      </section>

      <section className={styles.card} aria-label="Loading Payments & Balance">
        <SkeletonBone width="150px" height="16px" />
        <div className={styles.row}><SkeletonText width="74px" height="14px" /><SkeletonText width="76px" height="14px" /></div>
        <div className={styles.row}><SkeletonText width="126px" height="14px" /><SkeletonText width="76px" height="14px" /></div>
      </section>
    </div>

    <div className={styles.homeRightCol}>
      <section className={styles.card} aria-label="Loading Classes">
        <div className={styles.tabRow}>
          <SkeletonBone width={145} height={28} />
          <SkeletonBone width={120} height={28} />
          <SkeletonBone width={96} height={18} style={{ marginLeft: 'auto' }} />
        </div>
        <div className={styles.list}>
          {Array.from({ length: 4 }).map((_, i) => <ClassesRowSkeleton key={i} />)}
        </div>
      </section>
    </div>
  </div>
);

export const StudentPortalClassesSkeleton: React.FC = () => (
  <section className={styles.card} aria-busy="true" aria-label="Loading classes">
    <div className={styles.tabRow}>
      <SkeletonBone width={145} height={28} />
      <SkeletonBone width={120} height={28} />
    </div>
    <div className={styles.list}>
      {Array.from({ length: 6 }).map((_, i) => <ClassesRowSkeleton key={i} />)}
    </div>
  </section>
);

export const StudentPortalProfileSkeleton: React.FC = () => (
  <div className={styles.stack} aria-busy="true" aria-label="Loading profile">
    <section className={styles.card}>
      <SkeletonBone width="96px" height="16px" />
      <div className={styles.row}><SkeletonText width="74px" height="14px" /><SkeletonText width="76px" height="14px" /></div>
      <div className={styles.row}><SkeletonText width="126px" height="14px" /><SkeletonText width="76px" height="14px" /></div>
    </section>
    <section className={styles.card}>
      <SkeletonBone width="140px" height="16px" />
      <SkeletonBone height={38} />
      <SkeletonBone height={38} />
    </section>
  </div>
);

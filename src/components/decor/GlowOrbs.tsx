import React from 'react';
import styles from './glowOrbs.module.css';

export const GlowOrbs: React.FC = () => (
  <div className={styles.orbsLayer} aria-hidden="true" data-testid="glow-orbs">
    <span className={`${styles.orb} ${styles.orb1}`} />
    <span className={`${styles.orb} ${styles.orb2}`} />
    <span className={`${styles.orb} ${styles.orb3}`} />
    <span className={`${styles.orb} ${styles.orb4}`} />
  </div>
);

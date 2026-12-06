import React from 'react';
import styles from './loginDoodles.module.css';

export const LoginDoodles: React.FC = () => (
  <div className={styles.doodlesLayer} aria-hidden="true">
    <svg className={`${styles.doodle} ${styles.doodleStar}`} viewBox="0 0 64 64" fill="none">
      <path
        d="M32 7l7.5 15.2 16.8 2.4-12.1 11.8 2.9 16.7L32 45.2l-15.1 7.9 2.9-16.7L7.7 24.6l16.8-2.4L32 7z"
        fill="rgba(245, 173, 22, 0.14)"
        stroke="rgba(30, 58, 138, 0.16)"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
    </svg>

    <svg className={`${styles.doodle} ${styles.doodleCalendar}`} viewBox="0 0 64 64" fill="none">
      <rect x="10" y="14" width="44" height="40" rx="8" stroke="rgba(37, 99, 235, 0.16)" strokeWidth="2.5" />
      <path d="M10 26h44M22 9v10M42 9v10" stroke="rgba(30, 58, 138, 0.16)" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="22" cy="36" r="2.5" fill="rgba(245, 173, 22, 0.22)" />
      <circle cx="32" cy="36" r="2.5" fill="rgba(37, 99, 235, 0.16)" />
      <circle cx="42" cy="36" r="2.5" fill="rgba(37, 99, 235, 0.16)" />
      <circle cx="22" cy="45" r="2.5" fill="rgba(37, 99, 235, 0.16)" />
      <circle cx="32" cy="45" r="2.5" fill="rgba(245, 173, 22, 0.22)" />
    </svg>

    <svg className={`${styles.doodle} ${styles.doodleClock}`} viewBox="0 0 64 64" fill="none">
      <circle cx="32" cy="34" r="22" stroke="rgba(30, 58, 138, 0.16)" strokeWidth="2.5" />
      <path d="M26 8h12" stroke="rgba(37, 99, 235, 0.16)" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M32 22v12l8 5" stroke="rgba(30, 58, 138, 0.17)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="32" cy="34" r="3" fill="rgba(245, 173, 22, 0.22)" />
    </svg>

    <svg className={`${styles.doodle} ${styles.doodlePencil}`} viewBox="0 0 64 64" fill="none">
      <path
        d="M42 12l10 10-26 26-12 2 2-12L42 12z"
        stroke="rgba(37, 99, 235, 0.16)"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path d="M36 18l10 10" stroke="rgba(245, 173, 22, 0.28)" strokeWidth="3" strokeLinecap="round" />
      <path d="M16 48l4-10" stroke="rgba(30, 58, 138, 0.15)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  </div>
);

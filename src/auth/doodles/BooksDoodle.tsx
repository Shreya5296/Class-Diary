import React from 'react';
import styles from '../loginDoodleMotion.module.css';

export const BooksDoodle: React.FC = () => (
  <svg viewBox="0 0 84 80" width="100%" height="100%" fill="none">
    <defs>
      <linearGradient id="cdBookBlue" x1="10" y1="48" x2="72" y2="66" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#4F8DF9" />
        <stop offset="100%" stopColor="#2563EB" />
      </linearGradient>
      <linearGradient id="cdBookGold" x1="14" y1="30" x2="72" y2="48" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFD54A" />
        <stop offset="100%" stopColor="#F5AD16" />
      </linearGradient>
      <linearGradient id="cdBookCoral" x1="12" y1="14" x2="68" y2="32" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FA887A" />
        <stop offset="100%" stopColor="#F26B5B" />
      </linearGradient>
      <filter id="cdBooksShadow" x="-15%" y="-15%" width="130%" height="140%">
        <feDropShadow dx="0" dy="3" stdDeviation="2.2" floodColor="#1E3A8A" floodOpacity="0.15" />
      </filter>
    </defs>
    <g filter="url(#cdBooksShadow)">
      <rect x="10" y="50" width="60" height="16" rx="5" fill="url(#cdBookBlue)" stroke="#163B99" strokeWidth="1.5" />
      <rect x="20" y="53" width="46" height="10" rx="2.5" fill="#FFF6DD" stroke="#D9C598" strokeWidth="1" />
      <rect x="14" y="53" width="4" height="10" rx="2" fill="#FFFFFF" fillOpacity="0.55" />

      <rect x="14" y="33" width="58" height="16" rx="5" fill="url(#cdBookGold)" stroke="#C98A00" strokeWidth="1.5" />
      <rect x="24" y="36" width="44" height="10" rx="2.5" fill="#FFF6DD" stroke="#D9C598" strokeWidth="1" />
      <rect x="18" y="36" width="4" height="10" rx="2" fill="#FFFFFF" fillOpacity="0.58" />

      <g className={styles.topBook}>
        <rect x="11" y="16" width="56" height="16" rx="5" fill="url(#cdBookCoral)" stroke="#C9483B" strokeWidth="1.5" />
        <rect x="21" y="19" width="42" height="10" rx="2.5" fill="#FFF6DD" stroke="#D9C598" strokeWidth="1" />
        <rect x="15" y="19" width="4" height="10" rx="2" fill="#FFFFFF" fillOpacity="0.58" />
      </g>
    </g>
  </svg>
);

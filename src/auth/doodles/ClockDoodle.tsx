import React from 'react';
import styles from '../loginDoodleMotion.module.css';

export const ClockDoodle: React.FC = () => (
  <svg viewBox="0 0 80 84" width="100%" height="100%" fill="none">
    <defs>
      <linearGradient id="cdClockRim" x1="14" y1="14" x2="66" y2="70" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#3B5EC9" />
        <stop offset="100%" stopColor="#1E3A8A" />
      </linearGradient>
      <linearGradient id="cdClockFace" x1="20" y1="20" x2="60" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="100%" stopColor="#FFF6DD" />
      </linearGradient>
      <filter id="cdClockShadow" x="-15%" y="-15%" width="130%" height="140%">
        <feDropShadow dx="0" dy="3" stdDeviation="2.2" floodColor="#1E3A8A" floodOpacity="0.16" />
      </filter>
    </defs>
    <g filter="url(#cdClockShadow)">
      <rect x="33" y="7" width="14" height="7" rx="3.5" fill="#FFD54A" stroke="#C98A00" strokeWidth="1.4" />
      <circle cx="40" cy="44" r="28" fill="url(#cdClockRim)" stroke="#13265E" strokeWidth="1.6" />
      <circle cx="40" cy="44" r="21.5" fill="url(#cdClockFace)" stroke="#CBD5E1" strokeWidth="1" />
      <ellipse cx="32" cy="28" rx="9" ry="3.2" transform="rotate(-24 32 28)" fill="#FFFFFF" fillOpacity="0.6" />
      <circle cx="40" cy="27" r="1.6" fill="#1E3A8A" />
      <circle cx="57" cy="44" r="1.6" fill="#1E3A8A" />
      <circle cx="40" cy="61" r="1.6" fill="#1E3A8A" />
      <circle cx="23" cy="44" r="1.6" fill="#1E3A8A" />
      <line x1="40" y1="44" x2="49" y2="38" stroke="#2563EB" strokeWidth="3" strokeLinecap="round" />
      <line className={styles.clockMinuteHand} x1="40" y1="44" x2="40" y2="29" stroke="#1E3A8A" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="40" cy="44" r="3.2" fill="#F5AD16" stroke="#C98A00" strokeWidth="1.2" />
    </g>
  </svg>
);

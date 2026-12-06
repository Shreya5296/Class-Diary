import React from 'react';
import styles from '../loginDoodleMotion.module.css';

export const StarDoodle: React.FC = () => (
  <svg viewBox="0 0 80 80" width="100%" height="100%" fill="none">
    <defs>
      <linearGradient id="cdStarGrad" x1="16" y1="8" x2="64" y2="72" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFE169" />
        <stop offset="55%" stopColor="#FFD54A" />
        <stop offset="100%" stopColor="#F5AD16" />
      </linearGradient>
      <filter id="cdStarShadow" x="-15%" y="-15%" width="130%" height="140%">
        <feDropShadow dx="0" dy="3" stdDeviation="2.5" floodColor="#1E3A8A" floodOpacity="0.16" />
      </filter>
    </defs>
    <g filter="url(#cdStarShadow)">
      <path
        d="M40 9c2.2 0 4.1 1.2 5 3.2l6.1 12.6 13.8 2c2.2.3 3.9 1.9 4.5 4 .6 2.1 0 4.4-1.6 5.9l-10 9.7 2.4 13.8c.4 2.2-.5 4.4-2.3 5.7-1.8 1.3-4.2 1.5-6.1.4L40 59.8l-11.8 6.5c-1.9 1.1-4.3.9-6.1-.4-1.8-1.3-2.7-3.5-2.3-5.7l2.4-13.8-10-9.7c-1.6-1.5-2.2-3.8-1.6-5.9.6-2.1 2.3-3.7 4.5-4l13.8-2L35 12.2c.9-2 2.8-3.2 5-3.2z"
        fill="url(#cdStarGrad)"
        stroke="#C98A00"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <ellipse cx="32" cy="24" rx="8" ry="3.5" transform="rotate(-24 32 24)" fill="#FFFFFF" fillOpacity="0.62" />
      <g className={styles.starSmile}>
        <circle cx="33.5" cy="37" r="2.2" fill="#5C3A00" />
        <circle cx="46.5" cy="37" r="2.2" fill="#5C3A00" />
        <ellipse cx="30" cy="40.5" rx="2.5" ry="1.4" fill="#F26B5B" fillOpacity="0.55" />
        <ellipse cx="50" cy="40.5" rx="2.5" ry="1.4" fill="#F26B5B" fillOpacity="0.55" />
        <path d="M35.5 42.5c1.5 2.4 7.5 2.4 9 0" stroke="#5C3A00" strokeWidth="2.1" strokeLinecap="round" />
      </g>
    </g>
  </svg>
);

import React from 'react';

export const BulbDoodle: React.FC = () => (
  <svg viewBox="0 0 72 84" width="100%" height="100%" fill="none">
    <defs>
      <linearGradient id="cdBulbGlass" x1="20" y1="10" x2="52" y2="54" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFDF2" />
        <stop offset="48%" stopColor="#FFE680" />
        <stop offset="100%" stopColor="#F5AD16" />
      </linearGradient>
      <linearGradient id="cdBulbBase" x1="26" y1="54" x2="46" y2="74" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#94A3B8" />
        <stop offset="100%" stopColor="#475569" />
      </linearGradient>
      <filter id="cdBulbShadow" x="-15%" y="-15%" width="130%" height="140%">
        <feDropShadow dx="0" dy="3" stdDeviation="2.2" floodColor="#1E3A8A" floodOpacity="0.15" />
      </filter>
    </defs>
    <g filter="url(#cdBulbShadow)">
      <path
        d="M36 10c-12 0-21 9.2-21 20.8 0 7.6 4.2 13.7 8.5 18 2.2 2.2 3.5 4.8 3.8 7.2h17.4c.3-2.4 1.6-5 3.8-7.2 4.3-4.3 8.5-10.4 8.5-18C57 19.2 48 10 36 10z"
        fill="url(#cdBulbGlass)"
        stroke="#C98A00"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <ellipse cx="27" cy="24" rx="4.5" ry="9" transform="rotate(18 27 24)" fill="#FFFFFF" fillOpacity="0.68" />
      <path d="M30 44c1.5-5 10.5-5 12 0M36 33v13" stroke="#C98A00" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="27" y="56" width="18" height="11" rx="4" fill="url(#cdBulbBase)" stroke="#334155" strokeWidth="1.5" />
      <path d="M28 61.5h16" stroke="#CBD5E1" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M31 67h10l-1.5 4.5c-.4 1.2-1.5 2-2.8 2h-1.4c-1.3 0-2.4-.8-2.8-2L31 67z" fill="#1E3A8A" stroke="#13265E" strokeWidth="1.3" />
    </g>
  </svg>
);

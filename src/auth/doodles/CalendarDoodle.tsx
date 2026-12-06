import React from 'react';

export const CalendarDoodle: React.FC = () => (
  <svg viewBox="0 0 80 80" width="100%" height="100%" fill="none">
    <defs>
      <linearGradient id="cdCalBody" x1="12" y1="22" x2="68" y2="70" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="100%" stopColor="#FFF6DD" />
      </linearGradient>
      <linearGradient id="cdCalHead" x1="12" y1="18" x2="68" y2="34" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#4F8DF9" />
        <stop offset="100%" stopColor="#2563EB" />
      </linearGradient>
      <linearGradient id="cdCalStar" x1="34" y1="40" x2="48" y2="56" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFD54A" />
        <stop offset="100%" stopColor="#F5AD16" />
      </linearGradient>
      <filter id="cdCalShadow" x="-15%" y="-15%" width="130%" height="140%">
        <feDropShadow dx="0" dy="3" stdDeviation="2.2" floodColor="#1E3A8A" floodOpacity="0.16" />
      </filter>
    </defs>
    <g filter="url(#cdCalShadow)">
      <rect x="12" y="18" width="56" height="50" rx="10" fill="url(#cdCalBody)" stroke="#1E3A8A" strokeWidth="1.6" />
      <path d="M12 28c0-5.5 4.5-10 10-10h36c5.5 0 10 4.5 10 10v6H12v-6z" fill="url(#cdCalHead)" stroke="#1E3A8A" strokeWidth="1.5" />
      <ellipse cx="28" cy="23" rx="10" ry="2.2" fill="#FFFFFF" fillOpacity="0.52" />
      <rect x="24" y="10" width="6" height="13" rx="3" fill="#FFD54A" stroke="#C98A00" strokeWidth="1.3" />
      <rect x="50" y="10" width="6" height="13" rx="3" fill="#FFD54A" stroke="#C98A00" strokeWidth="1.3" />
      <path
        d="M40 40l2.8 5.6 6.2.9-4.5 4.3 1.1 6.1L40 54l-5.6 2.9 1.1-6.1-4.5-4.3 6.2-.9L40 40z"
        fill="url(#cdCalStar)"
        stroke="#C98A00"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
    </g>
  </svg>
);

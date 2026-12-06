import React from 'react';

export const BlockDoodle: React.FC = () => (
  <svg viewBox="0 0 80 80" width="100%" height="100%" fill="none">
    <defs>
      <linearGradient id="cdBlockFront" x1="12" y1="24" x2="48" y2="68" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="100%" stopColor="#DCEBFF" />
      </linearGradient>
      <linearGradient id="cdBlockTop" x1="18" y1="10" x2="64" y2="28" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#EFF6FF" />
        <stop offset="100%" stopColor="#BFDBFE" />
      </linearGradient>
      <linearGradient id="cdBlockSide" x1="48" y1="24" x2="68" y2="66" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#93C5FD" />
        <stop offset="100%" stopColor="#60A5FA" />
      </linearGradient>
      <filter id="cdBlockShadow" x="-15%" y="-15%" width="130%" height="140%">
        <feDropShadow dx="0" dy="3" stdDeviation="2.2" floodColor="#1E3A8A" floodOpacity="0.16" />
      </filter>
    </defs>
    <g filter="url(#cdBlockShadow)">
      <path d="M14 27l18-13c2.2-1.5 5-1.7 7.4-.5l25 11.5L47 36 14 27z" fill="url(#cdBlockTop)" stroke="#2563EB" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M47 36l17.5-11c1.5-.9 3.5.2 3.5 2v26.5c0 2.2-1.2 4.2-3 5.3L47 69V36z" fill="url(#cdBlockSide)" stroke="#1E3A8A" strokeWidth="1.5" strokeLinejoin="round" />
      <rect x="12" y="27" width="36" height="42" rx="7" fill="url(#cdBlockFront)" stroke="#2563EB" strokeWidth="1.6" />
      <ellipse cx="24" cy="33" rx="7" ry="2.2" fill="#FFFFFF" fillOpacity="0.65" />
      <path d="M23 57l7-18 7 18M25.5 51.5h9" stroke="#1E3A8A" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <text x="53" y="53" fill="#1E3A8A" fontSize="13" fontWeight="800" fontFamily="sans-serif" opacity="0.8">B</text>
    </g>
  </svg>
);

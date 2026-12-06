import React from 'react';

export const PencilDoodle: React.FC = () => (
  <svg viewBox="0 0 80 80" width="100%" height="100%" fill="none">
    <defs>
      <linearGradient id="cdPencilBody" x1="20" y1="20" x2="60" y2="60" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFE169" />
        <stop offset="100%" stopColor="#F5AD16" />
      </linearGradient>
      <linearGradient id="cdPencilEraser" x1="52" y1="10" x2="68" y2="26" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FA887A" />
        <stop offset="100%" stopColor="#F26B5B" />
      </linearGradient>
      <filter id="cdPencilShadow" x="-15%" y="-15%" width="130%" height="140%">
        <feDropShadow dx="0" dy="3" stdDeviation="2.2" floodColor="#1E3A8A" floodOpacity="0.16" />
      </filter>
    </defs>
    <g filter="url(#cdPencilShadow)">
      <path d="M51 15l14 14-35 35-14-14 35-35z" fill="url(#cdPencilBody)" stroke="#C98A00" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M54 12l5-5c2.2-2.2 5.8-2.2 8 0l6 6c2.2 2.2 2.2 5.8 0 8l-5 5-14-14z" fill="url(#cdPencilEraser)" stroke="#C9483B" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M47 19l14 14 5-5-14-14-5 5z" fill="#E2E8F0" stroke="#64748B" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M16 50l14 14-18 5 4-19z" fill="#FFF6DD" stroke="#C98A00" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M13.5 60.5l6 6-7.5 2.5 1.5-8.5z" fill="#1E3A8A" stroke="#13265E" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M25 49l26-26" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="2.4" strokeLinecap="round" />
    </g>
  </svg>
);

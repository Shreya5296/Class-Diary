import React from 'react';

export const CapDoodle: React.FC = () => (
  <svg viewBox="0 0 88 80" width="100%" height="100%" fill="none">
    <defs>
      <linearGradient id="cdCapTop" x1="14" y1="14" x2="74" y2="44" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#3B5EC9" />
        <stop offset="100%" stopColor="#1E3A8A" />
      </linearGradient>
      <linearGradient id="cdCapBand" x1="24" y1="36" x2="64" y2="58" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#3B82F6" />
        <stop offset="100%" stopColor="#2563EB" />
      </linearGradient>
      <linearGradient id="cdCapTassel" x1="68" y1="32" x2="72" y2="62" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFD54A" />
        <stop offset="100%" stopColor="#F5AD16" />
      </linearGradient>
      <filter id="cdCapShadow" x="-15%" y="-15%" width="130%" height="140%">
        <feDropShadow dx="0" dy="3" stdDeviation="2.2" floodColor="#1E3A8A" floodOpacity="0.16" />
      </filter>
    </defs>
    <g filter="url(#cdCapShadow)">
      <path
        d="M23 36v14c0 5.5 9.4 10 21 10s21-4.5 21-10V36H23z"
        fill="url(#cdCapBand)"
        stroke="#163175"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M44 12L9 27.5c-1.4.6-1.4 2.4 0 3L44 46l35-15.5c1.4-.6 1.4-2.4 0-3L44 12z"
        fill="url(#cdCapTop)"
        stroke="#13265E"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <ellipse cx="38" cy="23" rx="12" ry="3.2" transform="rotate(-14 38 23)" fill="#FFFFFF" fillOpacity="0.52" />
      <path d="M44 28l24 8.5v13" stroke="#F5AD16" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="44" cy="28" r="2.8" fill="#FFD54A" stroke="#C98A00" strokeWidth="1.2" />
      <path
        d="M68 49l-4.2 10.5c-.5 1.3.4 2.5 1.8 2.5h4.8c1.4 0 2.3-1.2 1.8-2.5L68 49z"
        fill="url(#cdCapTassel)"
        stroke="#C98A00"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
    </g>
  </svg>
);

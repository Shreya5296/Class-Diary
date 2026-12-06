import React from 'react';

export const BlockDoodle: React.FC = () => (
  <svg viewBox="0 0 100 100" width="100%" height="100%" fill="none">
    <defs>
      <linearGradient id="cdBlockTop" x1="25" y1="12" x2="75" y2="50" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFF6DD" />
        <stop offset="100%" stopColor="#FFE9A8" />
      </linearGradient>
      <linearGradient id="cdBlockLeft" x1="16" y1="31" x2="50" y2="88" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#BFDBFE" />
        <stop offset="100%" stopColor="#93C5FD" />
      </linearGradient>
      <linearGradient id="cdBlockRight" x1="50" y1="31" x2="84" y2="88" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#60A5FA" />
        <stop offset="100%" stopColor="#2563EB" />
      </linearGradient>
      <filter id="cdBlockShadow" x="-15%" y="-15%" width="130%" height="140%">
        <feDropShadow dx="0" dy="3" stdDeviation="2" floodColor="#1E3A8A" floodOpacity="0.16" />
      </filter>
    </defs>
    <g filter="url(#cdBlockShadow)">
      <polygon
        points="50,12 84,31 50,50 16,31"
        fill="url(#cdBlockTop)"
        stroke="#C98A00"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <polygon
        points="16,31 50,50 50,88 16,69"
        fill="url(#cdBlockLeft)"
        stroke="#2563EB"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <polygon
        points="50,50 84,31 84,69 50,88"
        fill="url(#cdBlockRight)"
        stroke="#1E3A8A"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />

      <path
        d="M18.5 31 L50 13.5 L81.5 31"
        stroke="#FFFFFF"
        strokeOpacity="0.7"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <ellipse cx="38" cy="25" rx="6" ry="2.2" transform="rotate(-29 38 25)" fill="#FFFFFF" fillOpacity="0.6" />
      <ellipse cx="26" cy="41" rx="4.5" ry="2" transform="rotate(29 26 41)" fill="#FFFFFF" fillOpacity="0.55" />

      <g transform="translate(50, 31) scale(1, 0.56)">
        <path
          d="M0 -11 L3.1 -3.6 L11 -2.8 L4.9 2.4 L6.8 10.2 L0 6 L-6.8 10.2 L-4.9 2.4 L-11 -2.8 L-3.1 -3.6 Z"
          fill="#F5AD16"
          stroke="#C98A00"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </g>

      <text
        x="0"
        y="0"
        transform="translate(33, 59.5) skewY(29)"
        fill="#1E3A8A"
        fontSize="26"
        fontWeight="800"
        fontFamily="system-ui, -apple-system, sans-serif"
        textAnchor="middle"
        dominantBaseline="central"
      >
        A
      </text>
      <text
        x="0"
        y="0"
        transform="translate(67, 59.5) skewY(-29)"
        fill="#FFF6DD"
        fontSize="26"
        fontWeight="800"
        fontFamily="system-ui, -apple-system, sans-serif"
        textAnchor="middle"
        dominantBaseline="central"
      >
        B
      </text>
    </g>
  </svg>
);

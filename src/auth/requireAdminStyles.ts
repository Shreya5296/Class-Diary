import React from 'react';

export const srOnlyStyle: React.CSSProperties = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  padding: 0,
  margin: '-1px',
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

export const inputStyle: React.CSSProperties = {
  height: '42px',
  fontSize: 'var(--font-size-sm)',
  borderRadius: 'var(--radius-md)',
  backgroundColor: '#ffffff',
  color: '#0f172a',
  border: '1px solid #cbd5e1',
  boxShadow: '0 1px 2px rgba(15, 23, 42, 0.05)',
};

export const errorStyle: React.CSSProperties = {
  color: '#b91c1c',
  backgroundColor: 'rgba(239, 68, 68, 0.1)',
  padding: '0.625rem 0.875rem',
  borderRadius: 'var(--radius-md)',
  fontSize: 'var(--font-size-xs)',
  textAlign: 'left',
  border: '1px solid rgba(239, 68, 68, 0.35)',
};

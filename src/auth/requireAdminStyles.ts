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

export const errorStyle: React.CSSProperties = {
  color: '#b91c1c',
  backgroundColor: 'rgba(239, 68, 68, 0.1)',
  padding: '0.625rem 0.875rem',
  borderRadius: 'var(--radius-md)',
  fontSize: 'var(--font-size-xs)',
  textAlign: 'left',
  border: '1px solid rgba(239, 68, 68, 0.35)',
};

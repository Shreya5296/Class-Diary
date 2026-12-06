import React from 'react';

export const bgStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'center',
  alignItems: 'center',
  minHeight: '100vh',
  padding: 'var(--space-6)',
  boxSizing: 'border-box',
  backgroundColor: '#eef2ff',
  backgroundImage:
    'radial-gradient(ellipse 700px 500px at 15% 10%, rgba(37, 99, 235, 0.16) 0%, transparent 65%), radial-gradient(ellipse 550px 450px at 85% 20%, rgba(139, 92, 246, 0.14) 0%, transparent 60%), radial-gradient(ellipse 500px 400px at 50% 85%, rgba(13, 148, 136, 0.10) 0%, transparent 60%)',
  fontFamily: 'var(--font-sans)',
};

export const containerStyle: React.CSSProperties = {
  maxWidth: '560px',
  width: '100%',
  textAlign: 'center',
  boxSizing: 'border-box',
};

export const formWrapperStyle: React.CSSProperties = {
  maxWidth: '360px',
  width: '100%',
  margin: '0 auto',
};

export const logoRowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '16px',
  maxWidth: '540px',
  width: '100%',
  margin: '0 auto var(--space-5)',
};

export const logoImgStyle: React.CSSProperties = {
  width: '140px',
  height: 'auto',
  aspectRatio: '1 / 1',
  flex: '0 1 140px',
  minWidth: 0,
  objectFit: 'contain',
  display: 'block',
};

export const wordmarkImgStyle: React.CSSProperties = {
  width: '340px',
  maxWidth: '340px',
  height: 'auto',
  flex: '1 1 auto',
  minWidth: 0,
  objectFit: 'contain',
  display: 'block',
};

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

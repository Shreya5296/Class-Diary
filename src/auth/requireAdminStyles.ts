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

export const cardStyle: React.CSSProperties = {
  maxWidth: '420px',
  width: '100%',
  background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 52%, #1e3a8a 100%)',
  padding: '2.5rem 2rem',
  borderRadius: 'var(--radius-xl)',
  boxShadow: '0 20px 35px -5px rgba(15, 23, 42, 0.45), 0 8px 16px rgba(37, 99, 235, 0.2)',
  border: '1px solid rgba(255, 255, 255, 0.18)',
  textAlign: 'center',
  boxSizing: 'border-box',
  position: 'relative',
  overflow: 'hidden',
};

export const logoImgStyle: React.CSSProperties = {
  width: '64px',
  height: '64px',
  borderRadius: 'var(--radius-xl)',
  objectFit: 'contain',
  display: 'block',
  margin: '0 auto var(--space-4)',
};

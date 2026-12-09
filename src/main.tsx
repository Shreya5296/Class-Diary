import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource-variable/inter';
import { App } from './app/App';
import './styles/global.css';

// Clear deprecated sidebar collapse preference from older sessions
try {
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem('classdiary_sidebar_collapsed');
  }
} catch {
  // Ignore storage restrictions
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element not found');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

const syncTheme = async () => {
  try {
    const context = await window.aicode?.context();
    document.body.dataset.theme = context?.theme === 'dark' ? 'dark' : 'light';
  } catch {
    document.body.dataset.theme = 'light';
  }
};

syncTheme();
window.addEventListener('aicode:theme', event => {
  const theme = typeof event.detail === 'string' ? event.detail : event.detail?.theme;
  document.body.dataset.theme = theme === 'dark' ? 'dark' : 'light';
});

createRoot(document.getElementById('root')).render(<App />);

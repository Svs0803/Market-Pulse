import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { primeVoices } from './speech';
import './styles.css';
import './tabs.css';
import './polish.css';

primeVoices();

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

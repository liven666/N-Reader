import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { initializeNgaCredentials } from './services/ngaCredentials';
import { initializeDisplay } from './contexts/display';
import { SettingsProvider } from './contexts/SettingsContext';

async function startApp() {
  const display = initializeDisplay();
  try { await initializeNgaCredentials(); } catch { /* Profile offers login recovery without blocking public browsing. */ }
  const system = await display;
  createRoot(document.getElementById('root')!).render(
    <StrictMode><SettingsProvider initialSystem={system}><App /></SettingsProvider></StrictMode>
  );
}

void startApp();

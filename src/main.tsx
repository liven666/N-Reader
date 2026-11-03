import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { initializeNgaCredentials } from './services/ngaCredentials';

async function startApp() {
  try { await initializeNgaCredentials(); } catch { /* Profile offers login recovery without blocking public browsing. */ }
  createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
}

void startApp();

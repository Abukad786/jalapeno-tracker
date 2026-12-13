import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import { seedIfEmpty } from './db';
import { applyTheme, getSettings, mirrorToDb } from './settings';
import './styles.css';

applyTheme(getSettings().theme);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme(getSettings().theme));
registerSW({ immediate: true });
if (navigator.storage?.persist) void navigator.storage.persist(); // keep photos from being evicted

seedIfEmpty().finally(() => {
  mirrorToDb();
  createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
});

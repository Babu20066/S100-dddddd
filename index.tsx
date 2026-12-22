import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import ErrorBoundary from './src/components/ErrorBoundary';
import { installGlobalStudentPhotoRecovery } from './src/utils/studentPhotoHelper';
import './index.css';

installGlobalStudentPhotoRecovery();

// Register PWA Service Worker in production; in dev, clear stale dev SWs that can serve mismatched Vite dep hashes
try {
  if (import.meta.env.PROD) {
    registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, reg) {
        if (reg) {
          // Gentle periodic SW update check every 60 minutes (never slows startup)
          window.setInterval(() => {
            if (navigator.onLine) reg.update().catch(() => {});
          }, 60 * 60 * 1000);
        }
      },
    });
  } else if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then((regs) => {
      regs.forEach((reg) => {
        if (reg.active?.scriptURL?.includes('dev-sw')) {
          reg.unregister().catch(() => {});
        }
      });
    }).catch(() => {});
  }
} catch {
  // Ignore in restricted preview frames
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
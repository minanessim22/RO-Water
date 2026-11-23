// Must stay the first import: sets html.phone and the root font-size before
// React renders (the CSP forbids an inline bootstrap script).
import './boot/phone.ts';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { AppProvider } from './store/AppContext.tsx';
import { App } from './App.tsx';
import '../style.css';

// Clickjacking guard (legacy app.js:3): hide the frame first, then try to break
// out; a cross-origin parent throws, which must not crash the bootstrap.
if (typeof window !== 'undefined' && window.top !== window.self) {
  document.documentElement.style.display = 'none';
  try {
    window.top!.location.href = window.self.location.href;
  } catch {
    // Cross-origin parent: stay hidden rather than render inside a frame.
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      <AppProvider>
        <App />
      </AppProvider>
    </React.StrictMode>
  );
}

// Service worker registration
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', {
      scope: '/',
      updateViaCache: 'none',
    }).catch((err) => {
      console.warn('SW registration failed:', err);
    });
  });
}

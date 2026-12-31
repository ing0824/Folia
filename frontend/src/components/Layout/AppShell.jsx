// Modified by the Folia project, 2026-12-31. See CHANGES.
import '../../editorStudio.css';
import React, { useEffect, useState } from 'react';
import Header from './Header.jsx';
import useTheme from '../../hooks/useTheme.js';

export default function AppShell({ children }) {
  useTheme(); // applies the persisted theme class to <html>
  const [focusMode, setFocusMode] = useState(false);

  useEffect(() => {
    const handleFocusMode = (event) => setFocusMode(Boolean(event.detail?.active));
    window.addEventListener('texowl:focus-mode-change', handleFocusMode);
    return () => window.removeEventListener('texowl:focus-mode-change', handleFocusMode);
  }, []);

  return (
    <div className="studio-editor h-screen w-screen flex flex-col bg-surface text-ink overflow-hidden">
      {!focusMode && <Header />}
      <main className="flex-1 overflow-hidden flex flex-col relative">
        {children}
      </main>
    </div>
  );
}

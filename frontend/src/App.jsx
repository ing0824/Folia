// Modified by the Folia project, 2026-12-31. See CHANGES.
// Folia 1.4 • 2026-12-30
/* Folia 1.3 • modified 2026-12-30 • see CHANGES */
/* Folia local edition • modified 2026-12-30 • see CHANGES */
import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import {Desk,useChildKeys} from './Desk.jsx';
import ProjectDashboard from './components/Projects/ProjectDashboard.jsx';
import MainLayout from './components/Layout/MainLayout.jsx';
import { DialogProvider } from './components/Common/DialogProvider.jsx';
import ErrorBoundary from './components/Common/ErrorBoundary.jsx';

// Editor pulls in CodeMirror + PDF.js — load it only when a project opens
const AppShell = lazy(() => import('./components/Layout/AppShell.jsx'));
const EditorView = lazy(() => import('./components/Layout/EditorView.jsx'));
import AboutPage from './components/About/AboutPage.jsx';
const OpenFilePage = lazy(() => import('./components/Projects/OpenFilePage.jsx'));

const EditorFallback = () => (
  <div className="h-screen w-screen flex items-center justify-center bg-surface text-muted">
    <span className="font-medium animate-pulse">Opening editor…</span>
  </div>
);

function App() {
  useChildKeys();
  const shell=window.parent===window;
  return (
    <ErrorBoundary>
    <DialogProvider>
      <BrowserRouter>
        {shell?<Desk><PageRoutes/></Desk>:<PageRoutes/>}
      </BrowserRouter></DialogProvider></ErrorBoundary>);
}
function PageRoutes(){return (<Routes>
        {/* Every page outside the editor shares the sidebar frame */}
        <Route path="/app" element={<MainLayout />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<ProjectDashboard mode="all" />} />
          <Route path="trash" element={<ProjectDashboard key="trash" mode="all"/>}/>
          <Route path="projects" element={<ProjectDashboard mode="all" />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="open" element={<Suspense fallback={<EditorFallback/>}><OpenFilePage /></Suspense>} />
        </Route>
        <Route
          path="/app/editor/:id"
          element={
            <Suspense fallback={<EditorFallback />}>
              <AppShell>
                <EditorView />
              </AppShell>
            </Suspense>
          }
        />
        {/* Local-first app: no landing/login — straight to the dashboard */}
        <Route path="*" element={<Navigate to="/app/dashboard" replace />} />
        </Routes>
  );
}

export default App;

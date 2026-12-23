import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppProvider, useApp } from './hooks/useApp.jsx';
import AppLayout from './layouts/AppLayout.jsx';

// Route-level code splitting for fast initial load
const AuthPage = lazy(() => import('./pages/AuthPage.jsx'));
const OverviewPage = lazy(() => import('./pages/OverviewPage.jsx'));
const JournalPage = lazy(() => import('./pages/JournalPage.jsx'));
const TradeFormPage = lazy(() => import('./pages/TradeFormPage.jsx'));
const CalendarPage = lazy(() => import('./pages/CalendarPage.jsx'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage.jsx'));
const PsychologyPage = lazy(() => import('./pages/PsychologyPage.jsx'));
const ReviewsPage = lazy(() => import('./pages/ReviewsPage.jsx'));
const SettingsPage = lazy(() => import('./pages/SettingsPage.jsx'));

export const routePrefetchers = {
  '/': () => import('./pages/OverviewPage.jsx'),
  '/journal': () => import('./pages/JournalPage.jsx'),
  '/new-trade': () => import('./pages/TradeFormPage.jsx'),
  '/calendar': () => import('./pages/CalendarPage.jsx'),
  '/analytics': () => import('./pages/AnalyticsPage.jsx'),
  '/psychology': () => import('./pages/PsychologyPage.jsx'),
  '/reviews': () => import('./pages/ReviewsPage.jsx'),
  '/settings': () => import('./pages/SettingsPage.jsx'),
};

function RouteFallback() {
  return (
    <div className="py-20 flex items-center justify-center font-mono text-[11.5px] text-muted">
      Loading view…
    </div>
  );
}

function ProtectedShell() {
  const { user, authLoading } = useApp();
  if (authLoading) {
    return (
      <div className="min-h-screen bg-bg flex items-center justify-center font-mono text-[12px] text-muted">
        Initializing EDGE JOURNAL…
      </div>
    );
  }
  if (!user) return <Navigate to="/auth" replace />;
  return <AppLayout />;
}

function PublicAuthGate() {
  const { user, authLoading } = useApp();
  if (authLoading) return null;
  if (user) return <Navigate to="/" replace />;
  return (
    <Suspense fallback={<RouteFallback />}>
      <AuthPage />
    </Suspense>
  );
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/auth" element={<PublicAuthGate />} />
            <Route element={<ProtectedShell />}>
              <Route index element={<OverviewPage />} />
              <Route path="/journal" element={<JournalPage />} />
              <Route path="/new-trade" element={<TradeFormPage />} />
              <Route path="/trades/:id/edit" element={<TradeFormPage />} />
              <Route path="/calendar" element={<CalendarPage />} />
              <Route path="/analytics" element={<AnalyticsPage />} />
              <Route path="/psychology" element={<PsychologyPage />} />
              <Route path="/reviews" element={<ReviewsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AppProvider>
  );
}

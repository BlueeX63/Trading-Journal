import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppProvider, useApp } from './hooks/useApp.jsx';
import AppLayout from './layouts/AppLayout.jsx';
import AuthPage from './pages/AuthPage.jsx';
import OverviewPage from './pages/OverviewPage.jsx';
import JournalPage from './pages/JournalPage.jsx';
import TradeFormPage from './pages/TradeFormPage.jsx';
import CalendarPage from './pages/CalendarPage.jsx';
import AnalyticsPage from './pages/AnalyticsPage.jsx';
import PsychologyPage from './pages/PsychologyPage.jsx';
import ReviewsPage from './pages/ReviewsPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';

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
  return <AuthPage />;
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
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
      </BrowserRouter>
    </AppProvider>
  );
}

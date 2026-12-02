import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { apiClient } from './api/client';
import { AppShell } from './components/layout/AppShell';
import { ToastProvider } from './components/ui/ToastProvider';
import { DashboardPage } from './pages/DashboardPage';
import { EmailEditorPage } from './pages/EmailEditorPage';
import { HistoryPage } from './pages/HistoryPage';
import { LiveExecutionPage } from './pages/LiveExecutionPage';
import { NewResearchPage } from './pages/NewResearchPage';
import { ResearchResultsPage } from './pages/ResearchResultsPage';
import type { HealthResponse } from './types';

export default function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);

  useEffect(() => {
    apiClient
      .getHealth()
      .then(setHealth)
      .catch(() => setHealth(null));
  }, []);

  return (
    <ToastProvider>
      <BrowserRouter>
        <AppShell health={health}>
          <Routes>
            <Route path="/" element={<DashboardPage health={health} />} />
            <Route path="/research/new" element={<NewResearchPage health={health} />} />
            <Route path="/research/:id/live" element={<LiveExecutionPage />} />
            <Route path="/research/:id" element={<ResearchResultsPage />} />
            <Route path="/research/:id/email" element={<EmailEditorPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
      </BrowserRouter>
    </ToastProvider>
  );
}

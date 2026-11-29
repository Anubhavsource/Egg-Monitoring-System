import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { HourglassLoader } from './components/HourglassLoader';
import { FarmAppProvider, useFarmApp } from './hooks/useFarmApp';
import { I18nProvider } from './i18n';
import { AlertsInsightsPage } from './pages/AlertsInsightsPage';
import { CollectionsPage } from './pages/CollectionsPage';
import { CoopPage } from './pages/CoopPage';
import { DevicesPage } from './pages/DevicesPage';
import { EggsPage } from './pages/EggsPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { QualityPage } from './pages/QualityPage';
import { SettingsPage } from './pages/SettingsPage';

const AppRoutes: React.FC = () => {
  const { isAuthenticated, authChecking, settings } = useFarmApp();

  return (
    <I18nProvider language={settings.language}>
      {authChecking ? (
        <HourglassLoader fullScreen size="lg" caption="Gathering today's eggs..." />
      ) : (
        <Routes>
          <Route
            path="/login"
            element={isAuthenticated ? <Navigate to="/" replace /> : <LoginPage />}
          />
          <Route
            path="/"
            element={isAuthenticated ? <AppShell /> : <Navigate to="/login" replace />}
          >
            <Route index element={<HomePage />} />
            <Route path="eggs" element={<EggsPage />} />
            <Route path="quality" element={<QualityPage />} />
            <Route path="coop" element={<CoopPage />} />
            <Route path="collections" element={<CollectionsPage />} />
            <Route path="alerts" element={<AlertsInsightsPage />} />
            <Route path="devices" element={<DevicesPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
          <Route path="*" element={<Navigate to={isAuthenticated ? '/' : '/login'} replace />} />
        </Routes>
      )}
    </I18nProvider>
  );
};

export default function App() {
  return (
    <BrowserRouter>
      <FarmAppProvider>
        <AppRoutes />
      </FarmAppProvider>
    </BrowserRouter>
  );
}

import React, { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Bell,
  Boxes,
  Cpu,
  Egg,
  Home,
  LogOut,
  Menu,
  Radio,
  Settings,
  ShieldCheck,
  Thermometer,
  WifiOff,
  X,
} from 'lucide-react';
import { useFarmApp } from '../hooks/useFarmApp';
import { useI18n } from '../i18n';
import { formatLocalDateTime } from '../utils/calculations';
import { HenEggLogo } from './FarmIllustrations';
import { PWAInstallButton } from './PWAInstallButton';

export const AppShell: React.FC = () => {
  const {
    settings,
    mockMode,
    streamStatus,
    isOnline,
    lastUpdatedIso,
    liveAnnouncement,
    openAlertsCount,
    signOut,
  } = useFarmApp();
  const { t } = useI18n();
  const [moreOpen, setMoreOpen] = useState(false);
  const location = useLocation();

  const primaryDesktopNav = [
    { to: '/', label: t.nav.home, icon: Home, end: true },
    { to: '/eggs', label: t.nav.eggs, icon: Egg },
    { to: '/quality', label: t.nav.quality, icon: ShieldCheck },
    { to: '/coop', label: t.nav.coop, icon: Thermometer },
    { to: '/collections', label: t.nav.collections, icon: Boxes },
    { to: '/alerts', label: t.nav.alerts, icon: Bell, badge: openAlertsCount },
    { to: '/devices', label: t.nav.devices, icon: Cpu },
    { to: '/settings', label: t.nav.settings, icon: Settings },
  ];

  const mobileTabs = [
    { to: '/', label: t.nav.home, icon: Home, end: true },
    { to: '/eggs', label: t.nav.eggs, icon: Egg },
    { to: '/coop', label: t.nav.coop, icon: Thermometer },
    { to: '/alerts', label: t.nav.alerts, icon: Bell, badge: openAlertsCount },
  ];

  const moreLinks = [
    { to: '/collections', label: t.nav.collections, icon: Boxes },
    { to: '/quality', label: t.nav.quality, icon: ShieldCheck },
    { to: '/alerts#insights', label: t.nav.insights, icon: Bell },
    { to: '/devices', label: t.nav.devices, icon: Cpu },
    { to: '/settings', label: t.nav.settings, icon: Settings },
  ];

  const isMoreRouteActive = ['/collections', '/quality', '/devices', '/settings'].includes(
    location.pathname
  );

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#FBF7EE] dark:bg-[#1C1815] text-[#3B2F2A] dark:text-[#F5EFE6]">
      {/* Polite live region for new eggs and alerts */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Desktop Left Sidebar */}
      <aside
        aria-label="Farm navigation"
        className="hidden md:flex md:flex-col md:w-64 lg:w-72 shrink-0 bg-white dark:bg-[#26211D] border-r border-[#E6DDD0] dark:border-[#3E352D] p-4 sticky top-0 h-screen"
      >
        <div className="flex items-center gap-3 px-2 py-2 mb-4">
          <HenEggLogo className="w-11 h-11 shrink-0" />
          <div className="min-w-0">
            <div className="font-extrabold text-lg leading-tight truncate">
              {settings.farmName}
            </div>
            <div className="text-xs font-bold text-[#5C4C44] dark:text-[#D5C8B8] truncate">
              {t.common.appName}
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto">
          {primaryDesktopNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `min-h-[48px] px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-3 font-bold transition-colors ${
                    isActive
                      ? 'bg-[#4F7F5B] text-white'
                      : 'text-[#3B2F2A] dark:text-[#F5EFE6] hover:bg-[#F4EFE2] dark:hover:bg-[#302923]'
                  }`
                }
              >
                <span className="flex items-center gap-3 whitespace-nowrap">
                  <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="min-w-[26px] h-6 px-2 rounded-full bg-[#F2B84B] text-[#3B2F2A] text-xs font-extrabold inline-flex items-center justify-center tabular-nums">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-[#E6DDD0] dark:border-[#3E352D]">
          <button
            type="button"
            onClick={signOut}
            className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl flex items-center gap-3 font-bold text-[#5C4C44] dark:text-[#D5C8B8] hover:bg-[#F4EFE2] dark:hover:bg-[#302923] transition-colors"
          >
            <LogOut className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>{t.common.signOut}</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Slim Top Bar */}
        <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#26211D]/95 backdrop-blur-sm border-b border-[#E6DDD0] dark:border-[#3E352D] px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <HenEggLogo className="w-8 h-8 md:hidden shrink-0" />
            <span className="font-extrabold text-base sm:text-lg truncate">
              {settings.farmName}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <PWAInstallButton variant="compact" />

            {mockMode && (
              <span className="px-2.5 py-1 rounded-lg bg-[#FDF3DC] dark:bg-[#46361D] border border-[#F2B84B]/60 text-[#3B2F2A] dark:text-[#F5EFE6] text-xs font-extrabold whitespace-nowrap shrink-0">
                {t.common.demoDataBadge}
              </span>
            )}

            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-extrabold whitespace-nowrap shrink-0 ${
                streamStatus === 'live'
                  ? 'bg-[#E5F2E8] dark:bg-[#243B2A] text-[#2F5739] dark:text-[#98D4A6]'
                  : streamStatus === 'polling'
                    ? 'bg-[#FDF3DC] dark:bg-[#46361D] text-[#7D530E] dark:text-[#F6CB77]'
                    : 'bg-[#FCEAE6] dark:bg-[#43231D] text-[#9E3520] dark:text-[#F19986]'
              }`}
            >
              {streamStatus === 'offline' ? (
                <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Radio className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>
                {streamStatus === 'live'
                  ? t.common.liveBadge
                  : streamStatus === 'polling'
                    ? t.common.pollingBadge
                    : t.common.offlineBadge}
              </span>
            </span>
          </div>
        </header>

        {/* Offline / Last Updated Banner */}
        {!isOnline && (
          <div
            role="status"
            className="bg-[#FDF3DC] dark:bg-[#3B2E1A] border-b border-[#F2B84B] px-4 py-2 text-sm font-bold text-[#3B2F2A] dark:text-[#F5EFE6] flex flex-wrap items-center justify-center gap-2"
          >
            <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {t.common.offlineBadge} — showing saved farm data.
              {lastUpdatedIso && ` ${t.common.lastUpdated}: ${formatLocalDateTime(lastUpdatedIso)}`}
            </span>
          </div>
        )}

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 md:pb-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#26211D]/95 backdrop-blur-md border-t border-[#E6DDD0] dark:border-[#3E352D] grid grid-cols-5 h-16"
      >
        {mobileTabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-xs font-bold transition-colors ${
                  isActive
                    ? 'text-[#3B6646] dark:text-[#86C495]'
                    : 'text-[#5C4C44] dark:text-[#D5C8B8]'
                }`
              }
            >
              <span className="relative">
                <Icon className="w-5 h-5" aria-hidden="true" />
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#F2B84B] text-[#3B2F2A] text-[10px] font-extrabold inline-flex items-center justify-center tabular-nums">
                    {tab.badge}
                  </span>
                )}
              </span>
              <span className="truncate max-w-full px-1">{tab.label}</span>
            </NavLink>
          );
        })}

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-expanded={moreOpen}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-xs font-bold transition-colors ${
            isMoreRouteActive || moreOpen
              ? 'text-[#3B6646] dark:text-[#86C495]'
              : 'text-[#5C4C44] dark:text-[#D5C8B8]'
          }`}
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
          <span>{t.nav.more}</span>
        </button>
      </nav>

      {/* Mobile "More" Drawer */}
      {moreOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/50 flex items-end"
          role="dialog"
          aria-modal="true"
          aria-label="More farm pages"
        >
          <div className="w-full rounded-t-3xl bg-white dark:bg-[#26211D] border-t border-[#E6DDD0] dark:border-[#3E352D] p-5 pb-8 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-extrabold">{t.nav.more}</h2>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label={t.common.close}
                className="min-w-[48px] min-h-[48px] inline-flex items-center justify-center rounded-xl hover:bg-[#F4EFE2] dark:hover:bg-[#302923]"
              >
                <X className="w-6 h-6" aria-hidden="true" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {moreLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMoreOpen(false)}
                    className="min-h-[48px] px-4 py-3 rounded-xl bg-[#FBF7EE] dark:bg-[#302923] flex items-center gap-3 font-bold text-[#3B2F2A] dark:text-[#F5EFE6]"
                  >
                    <Icon className="w-5 h-5 text-[#4F7F5B]" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  signOut();
                }}
                className="min-h-[48px] px-4 py-3 rounded-xl border border-[#E6DDD0] dark:border-[#3E352D] flex items-center gap-3 font-bold text-[#B9442D] dark:text-[#E07058] mt-2"
              >
                <LogOut className="w-5 h-5" aria-hidden="true" />
                <span>{t.common.signOut}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

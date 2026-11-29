import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { farmApi, getLastUpdatedIso, onUnauthorized } from '../api/client';
import {
  getAuthToken,
  getRuntimeConfig,
  saveRuntimeConfig,
  setAuthToken,
} from '../api/runtimeConfig';
import { INITIAL_SETTINGS } from '../mock/seedData';
import type { FarmSettings, StreamEvent, UserProfile } from '../types';
import { useOnlineStatus } from './useOnlineStatus';

const PREFS_KEY = 'egg_monitor_ui_prefs_v1';

interface FarmAppContextValue {
  user: UserProfile | null;
  isAuthenticated: boolean;
  authChecking: boolean;
  settings: FarmSettings;
  mockMode: boolean;
  baseUrl: string;
  streamStatus: 'live' | 'polling' | 'offline';
  isOnline: boolean;
  lastUpdatedIso: string | null;
  liveTick: number;
  liveAnnouncement: string;
  openAlertsCount: number;
  signIn: (username: string, password: string, rememberMe: boolean) => Promise<void>;
  signOut: () => void;
  updateSettings: (patch: Partial<FarmSettings>) => Promise<void>;
  applyServerConfig: (newBaseUrl: string, newMockMode: boolean) => void;
  refreshAlertsCount: () => Promise<void>;
}

const FarmAppContext = createContext<FarmAppContextValue | null>(null);

function loadLocalPrefs(): Partial<FarmSettings> {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveLocalPrefs(s: FarmSettings) {
  try {
    localStorage.setItem(
      PREFS_KEY,
      JSON.stringify({
        language: s.language,
        textSize: s.textSize,
        theme: s.theme,
        weightUnit: s.weightUnit,
        tempUnit: s.tempUnit,
        liveUpdates: s.liveUpdates,
        alertSound: s.alertSound,
      })
    );
  } catch {
    // ignore
  }
}

function playGentleAlertBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, ctx.currentTime);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  } catch {
    // ignore audio restrictions
  }
}

export const FarmAppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isOnline = useOnlineStatus();
  const initialRt = getRuntimeConfig();
  const [mockMode, setMockMode] = useState(initialRt.mockMode);
  const [baseUrl, setBaseUrl] = useState(initialRt.baseUrl);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [settings, setSettings] = useState<FarmSettings>(() => ({
    ...INITIAL_SETTINGS,
    ...loadLocalPrefs(),
  }));
  const [streamStatus, setStreamStatus] = useState<'live' | 'polling' | 'offline'>('live');
  const [lastUpdatedIso, setLastUpdatedIso] = useState<string | null>(() => getLastUpdatedIso());
  const [liveTick, setLiveTick] = useState(0);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const [openAlertsCount, setOpenAlertsCount] = useState(0);

  // Sync theme and text-size to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.dataset.textSize = settings.textSize;
    root.lang = settings.language;
    saveLocalPrefs(settings);
  }, [settings]);

  const refreshAlertsCount = useCallback(async () => {
    try {
      const list = await farmApi.getAlerts();
      setOpenAlertsCount(list.filter((a) => !a.acknowledged).length);
    } catch {
      // ignore background count error
    }
  }, []);

  const signOut = useCallback(() => {
    setAuthToken(null, false);
    setUser(null);
  }, []);

  useEffect(() => {
    onUnauthorized(signOut);
  }, [signOut]);

  // Check initial auth token or ?autostart=1 in demo mode
  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const autostart = params.get('autostart') === '1';
        const token = getAuthToken();

        if (token) {
          const profile = await farmApi.me();
          const remoteSettings = await farmApi.getSettings();
          if (active) {
            setUser(profile);
            setSettings((prev) => ({ ...remoteSettings, ...loadLocalPrefs(), farmName: remoteSettings.farmName || prev.farmName }));
          }
        } else if (autostart && getRuntimeConfig().mockMode) {
          const loginRes = await farmApi.login('farmer', 'demo', false);
          const remoteSettings = await farmApi.getSettings();
          if (active) {
            setUser(loginRes.user);
            setSettings((prev) => ({ ...remoteSettings, ...loadLocalPrefs() }));
          }
        }
      } catch {
        setAuthToken(null, false);
        if (active) setUser(null);
      } finally {
        if (active) setAuthChecking(false);
      }
    };
    init();
    return () => {
      active = false;
    };
  }, []);

  // Subscribe to live updates when authenticated
  useEffect(() => {
    if (!user) return;
    refreshAlertsCount();

    if (!settings.liveUpdates) {
      setStreamStatus(isOnline ? 'polling' : 'offline');
      return;
    }

    const unsub = farmApi.subscribeLiveStream(
      (ev: StreamEvent) => {
        setLastUpdatedIso(new Date().toISOString());
        if (ev.type === 'egg') {
          setLiveTick((n) => n + 1);
          setLiveAnnouncement(`New egg weighed: ${ev.egg.weightG} grams, ${ev.egg.quality}.`);
        } else if (ev.type === 'env' || ev.type === 'tray') {
          setLiveTick((n) => n + 1);
        } else if (ev.type === 'alert') {
          setLiveTick((n) => n + 1);
          refreshAlertsCount();
          if (ev.alert.severity === 'urgent' && settings.alertSound) {
            playGentleAlertBeep();
          }
          setLiveAnnouncement(`New farm alert: ${ev.alert.title}`);
        }
      },
      (status) => {
        setStreamStatus(isOnline ? status : 'offline');
      }
    );

    return unsub;
  }, [user, settings.liveUpdates, settings.alertSound, isOnline, mockMode, baseUrl, refreshAlertsCount]);

  useEffect(() => {
    if (!isOnline) {
      setStreamStatus('offline');
    }
  }, [isOnline]);

  const signIn = async (username: string, password: string, rememberMe: boolean) => {
    const res = await farmApi.login(username, password, rememberMe);
    setUser(res.user);
    try {
      const remoteSettings = await farmApi.getSettings();
      setSettings((prev) => ({ ...remoteSettings, ...loadLocalPrefs() }));
      setLastUpdatedIso(new Date().toISOString());
    } catch {
      // keep local settings if remote fetch fails right after login
    }
  };

  const updateSettings = async (patch: Partial<FarmSettings>) => {
    const merged: FarmSettings = {
      ...settings,
      ...patch,
      sizeLimits: { ...settings.sizeLimits, ...(patch.sizeLimits ?? {}) },
      comfortLimits: { ...settings.comfortLimits, ...(patch.comfortLimits ?? {}) },
    };
    setSettings(merged);
    if (user) {
      try {
        const saved = await farmApi.updateSettings(patch);
        setSettings((prev) => ({ ...saved, textSize: prev.textSize, theme: prev.theme, language: prev.language }));
      } catch {
        // keep optimistic local update
      }
    }
  };

  const applyServerConfig = (newBaseUrl: string, newMockMode: boolean) => {
    saveRuntimeConfig(newBaseUrl, newMockMode);
    setBaseUrl(newBaseUrl);
    setMockMode(newMockMode);
    if (!newMockMode) {
      signOut();
    } else {
      setLiveTick((n) => n + 1);
    }
  };

  return (
    <FarmAppContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        authChecking,
        settings,
        mockMode,
        baseUrl,
        streamStatus: isOnline ? streamStatus : 'offline',
        isOnline,
        lastUpdatedIso,
        liveTick,
        liveAnnouncement,
        openAlertsCount,
        signIn,
        signOut,
        updateSettings,
        applyServerConfig,
        refreshAlertsCount,
      }}
    >
      {children}
    </FarmAppContext.Provider>
  );
};

export function useFarmApp() {
  const ctx = useContext(FarmAppContext);
  if (!ctx) throw new Error('useFarmApp must be used inside FarmAppProvider');
  return ctx;
}

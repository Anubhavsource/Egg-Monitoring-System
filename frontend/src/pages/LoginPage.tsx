import React, { useState } from 'react';
import { Eye, EyeOff, Globe, Server } from 'lucide-react';
import { farmApi } from '../api/client';
import { getRememberMePreference } from '../api/runtimeConfig';
import { HenEggLogo } from '../components/FarmIllustrations';
import { GlassCheckbox } from '../components/GlassCheckbox';
import { HourglassLoader } from '../components/HourglassLoader';
import { SocialGrid } from '../components/SocialGrid';
import { useFarmApp } from '../hooks/useFarmApp';
import { useI18n } from '../i18n';
import type { LanguageCode } from '../types';
import { explainConnectionFailure, normalizeServerUrl } from '../utils/calculations';

export const LoginPage: React.FC = () => {
  const { settings, mockMode, baseUrl, signIn, updateSettings, applyServerConfig } = useFarmApp();
  const { t } = useI18n();

  const [username, setUsername] = useState(mockMode ? 'farmer' : '');
  const [password, setPassword] = useState(mockMode ? 'demo' : '');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => getRememberMePreference());
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Optional quick server switcher on login when connecting to a real server
  const [showServerPanel, setShowServerPanel] = useState(false);
  const [serverAddress, setServerAddress] = useState(baseUrl);
  const [useDemo, setUseDemo] = useState(mockMode);
  const [testState, setTestState] = useState<{ ok: boolean; msg: string; detail?: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!username.trim() || !password.trim()) {
      setErrorMsg(t.login.emptyValidation);
      return;
    }

    setSubmitting(true);
    try {
      await signIn(username.trim(), password, rememberMe);
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      if (raw.toLowerCase().includes('401') || raw.toLowerCase().includes('credential') || raw.toLowerCase().includes('match')) {
        setErrorMsg(t.login.invalidCredentials);
      } else {
        setErrorMsg(raw || t.login.serverError);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleTestServer = async () => {
    setTestState(null);
    try {
      const normalized = normalizeServerUrl(serverAddress);
      await farmApi.testHealth(normalized);
      setTestState({ ok: true, msg: `${t.settingsPage.connected} (${normalized})` });
    } catch (err) {
      const info = explainConnectionFailure(
        err,
        serverAddress,
        typeof window !== 'undefined' ? window.location.protocol : 'http:'
      );
      setTestState({
        ok: false,
        msg: info.headline,
        detail: info.mixedContentFix || info.reasons[0],
      });
    }
  };

  const handleSaveServer = () => {
    try {
      const normalized = useDemo ? baseUrl : normalizeServerUrl(serverAddress);
      applyServerConfig(normalized || baseUrl, useDemo);
      setShowServerPanel(false);
      setErrorMsg(null);
    } catch (err) {
      setTestState({
        ok: false,
        msg: err instanceof Error ? err.message : 'Invalid server address',
      });
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#FBF7EE] dark:bg-[#1C1815] text-[#3B2F2A] dark:text-[#F5EFE6] px-4 py-4">
      <main className="w-full max-w-md mx-auto flex-1 flex flex-col justify-center">
        <div className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 sm:p-6 shadow-sm">
          {/* Header with Logo & Language */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <HenEggLogo className="w-12 h-12 shrink-0" />
              <div>
                <h1 className="text-2xl font-extrabold leading-tight">
                  {settings.farmName}
                </h1>
                <p className="text-sm font-bold text-[#5C4C44] dark:text-[#D5C8B8]">
                  {t.common.appName}
                </p>
              </div>
            </div>

            <label className="flex items-center gap-1.5 text-sm font-bold">
              <Globe className="w-4 h-4 text-[#4F7F5B]" aria-hidden="true" />
              <span className="sr-only">{t.login.languageLabel}</span>
              <select
                aria-label={t.login.languageLabel}
                value={settings.language}
                onChange={(e) => updateSettings({ language: e.target.value as LanguageCode })}
                className="min-h-[44px] px-2.5 rounded-xl bg-[#F4EFE2] dark:bg-[#302923] border border-[#D8CCB8] dark:border-[#4A3F36] text-sm font-bold"
              >
                <option value="en">English</option>
                <option value="es">Español</option>
              </select>
            </label>
          </div>

          <p className="mt-4 text-base text-[#5C4C44] dark:text-[#D5C8B8]">
            {t.login.welcome}
          </p>

          {mockMode && (
            <div className="mt-4 p-3.5 rounded-xl bg-[#FDF3DC] dark:bg-[#3A2E1A] border border-[#F2B84B]/60 text-sm font-bold text-[#3B2F2A] dark:text-[#F5EFE6]">
              {t.login.demoNote}
            </div>
          )}

          {submitting ? (
            <div className="py-8">
              <HourglassLoader size="lg" caption={t.login.signingIn} />
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
              <div>
                <label
                  htmlFor="login-username"
                  className="block text-sm font-bold mb-1.5"
                >
                  {t.login.usernameLabel}
                </label>
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={t.login.usernamePlaceholder}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#FBF7EE] dark:bg-[#302923] border border-[#D8CCB8] dark:border-[#4A3F36] text-base font-semibold"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-sm font-bold mb-1.5"
                >
                  {t.login.passwordLabel}
                </label>
                <div className="relative flex items-center">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t.login.passwordPlaceholder}
                    className="w-full min-h-[48px] pl-4 pr-14 rounded-xl bg-[#FBF7EE] dark:bg-[#302923] border border-[#D8CCB8] dark:border-[#4A3F36] text-base font-semibold"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? t.login.hidePassword : t.login.showPassword}
                    className="absolute right-1 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-[#5C4C44] dark:text-[#D5C8B8] hover:bg-[#E6DDD0]/60 dark:hover:bg-[#3E352D]"
                  >
                    {showPassword ? (
                      <EyeOff className="w-5 h-5" aria-hidden="true" />
                    ) : (
                      <Eye className="w-5 h-5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <GlassCheckbox
                  checked={rememberMe}
                  onChange={setRememberMe}
                  label={t.login.rememberMe}
                />
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-[#FCEAE6] dark:bg-[#3B211C] border border-[#E8B8AE] dark:border-[#7A3B2E] text-sm font-bold text-[#9E3520] dark:text-[#F19986]"
                >
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                className="w-full min-h-[52px] rounded-xl bg-[#4F7F5B] hover:bg-[#3B6646] text-white text-lg font-extrabold shadow-sm transition-colors"
              >
                {t.login.signIn}
              </button>
            </form>
          )}

          {/* Optional server quick switch */}
          <div className="mt-5 pt-4 border-t border-[#E6DDD0] dark:border-[#3E352D]">
            <button
              type="button"
              onClick={() => setShowServerPanel((s) => !s)}
              className="min-h-[44px] text-sm font-bold text-[#376A87] dark:text-[#6CAAD0] inline-flex items-center gap-2 hover:underline"
            >
              <Server className="w-4 h-4" aria-hidden="true" />
              <span>{t.login.connectServerLink}</span>
            </button>

            {showServerPanel && (
              <div className="mt-3 p-4 rounded-xl bg-[#F4EFE2] dark:bg-[#302923] space-y-3">
                <label className="block text-sm font-bold">
                  <span>{t.settingsPage.serverAddress}</span>
                  <input
                    type="text"
                    value={serverAddress}
                    onChange={(e) => setServerAddress(e.target.value)}
                    placeholder={t.settingsPage.serverPlaceholder}
                    className="mt-1 w-full min-h-[48px] px-3 rounded-xl bg-white dark:bg-[#26211D] border border-[#D8CCB8] dark:border-[#4A3F36] text-sm font-semibold"
                  />
                </label>

                <GlassCheckbox
                  checked={useDemo}
                  onChange={setUseDemo}
                  label={t.settingsPage.useDemoData}
                />

                {testState && (
                  <div
                    role="status"
                    className={`p-3 rounded-xl text-sm font-bold ${
                      testState.ok
                        ? 'bg-[#E5F2E8] text-[#2F5739]'
                        : 'bg-[#FCEAE6] text-[#9E3520]'
                    }`}
                  >
                    <div>{testState.msg}</div>
                    {testState.detail && <div className="mt-1 font-normal">{testState.detail}</div>}
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleTestServer}
                    className="min-h-[48px] px-4 rounded-xl border border-[#4F7F5B] font-bold text-sm text-[#3B6646] dark:text-[#86C495]"
                  >
                    {t.settingsPage.testConnection}
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveServer}
                    className="min-h-[48px] px-4 rounded-xl bg-[#4F7F5B] text-white font-bold text-sm"
                  >
                    {t.common.save}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Slim Footer with Social Grid */}
      <footer className="mt-4 pt-4 border-t border-[#E6DDD0] dark:border-[#3E352D] max-w-md w-full mx-auto flex flex-col items-center gap-2">
        <p className="text-sm font-bold text-[#5C4C44] dark:text-[#D5C8B8]">
          {t.settingsPage.helpSection}
        </p>
        <SocialGrid compact />
      </footer>
    </div>
  );
};

import React, { useState } from 'react';
import { CheckCircle2, Download, Server, WifiOff } from 'lucide-react';
import { farmApi } from '../api/client';
import { GlassCheckbox } from '../components/GlassCheckbox';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { SocialGrid } from '../components/SocialGrid';
import { APP_NAME } from '../config';
import { useFarmApp } from '../hooks/useFarmApp';
import { useI18n } from '../i18n';
import type { LanguageCode, TempUnit, TextSizeOption, WeightUnit } from '../types';
import { explainConnectionFailure, normalizeServerUrl } from '../utils/calculations';

export const SettingsPage: React.FC = () => {
  const { settings, mockMode, baseUrl, updateSettings, applyServerConfig } = useFarmApp();
  const { t } = useI18n();

  const [farmName, setFarmName] = useState(settings.farmName);
  const [henCount, setHenCount] = useState(String(settings.henCount));
  const [smallMax, setSmallMax] = useState(String(settings.sizeLimits.smallMaxG));
  const [mediumMax, setMediumMax] = useState(String(settings.sizeLimits.mediumMaxG));
  const [largeMax, setLargeMax] = useState(String(settings.sizeLimits.largeMaxG));
  const [tempMin, setTempMin] = useState(String(settings.comfortLimits.tempMinC));
  const [tempMax, setTempMax] = useState(String(settings.comfortLimits.tempMaxC));
  const [humidityMin, setHumidityMin] = useState(String(settings.comfortLimits.humidityMinPct));
  const [humidityMax, setHumidityMax] = useState(String(settings.comfortLimits.humidityMaxPct));
  const [lightTarget, setLightTarget] = useState(String(settings.comfortLimits.lightTargetHours));
  const [flockMessage, setFlockMessage] = useState<string | null>(null);
  const [flockError, setFlockError] = useState<string | null>(null);

  // Server connection state
  const [serverInput, setServerInput] = useState(baseUrl);
  const [useDemo, setUseDemo] = useState(mockMode);
  const [testingConn, setTestingConn] = useState(false);
  const [connResult, setConnResult] = useState<{
    ok: boolean;
    headline: string;
    reasons?: string[];
    mixedContentFix?: string;
  } | null>(null);
  const [serverSavedMsg, setServerSavedMsg] = useState<string | null>(null);

  const handleSaveFlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setFlockMessage(null);
    setFlockError(null);

    const hens = Number(henCount);
    const sMax = Number(smallMax);
    const mMax = Number(mediumMax);
    const lMax = Number(largeMax);
    const tMin = Number(tempMin);
    const tMax = Number(tempMax);
    const hMin = Number(humidityMin);
    const hMax = Number(humidityMax);
    const lHours = Number(lightTarget);

    if (!farmName.trim()) {
      setFlockError('Please enter a name for your farm.');
      return;
    }
    if (!Number.isFinite(hens) || hens < 1) {
      setFlockError('Number of laying hens must be at least 1.');
      return;
    }
    if (!(sMax < mMax && mMax < lMax)) {
      setFlockError('Size limits must go up in order: Small < Medium < Large.');
      return;
    }
    if (!(tMin < tMax) || !(hMin < hMax)) {
      setFlockError('Minimum comfort limits must be lower than maximum limits.');
      return;
    }

    await updateSettings({
      farmName: farmName.trim(),
      henCount: Math.round(hens),
      sizeLimits: { smallMaxG: sMax, mediumMaxG: mMax, largeMaxG: lMax },
      comfortLimits: {
        tempMinC: tMin,
        tempMaxC: tMax,
        humidityMinPct: hMin,
        humidityMaxPct: hMax,
        lightTargetHours: lHours,
      },
    });
    setFlockMessage(t.settingsPage.savedMessage);
  };

  const handleTestConnection = async () => {
    setTestingConn(true);
    setConnResult(null);
    try {
      const normalized = normalizeServerUrl(serverInput);
      await farmApi.testHealth(normalized);
      setConnResult({
        ok: true,
        headline: `${t.settingsPage.connected} (${normalized})`,
      });
    } catch (err) {
      const info = explainConnectionFailure(
        err,
        serverInput,
        typeof window !== 'undefined' ? window.location.protocol : 'http:'
      );
      setConnResult({
        ok: false,
        headline: info.headline,
        reasons: info.reasons,
        mixedContentFix: info.mixedContentFix,
      });
    } finally {
      setTestingConn(false);
    }
  };

  const handleSaveServer = () => {
    setServerSavedMsg(null);
    setConnResult(null);
    try {
      const normalized = useDemo ? baseUrl : normalizeServerUrl(serverInput);
      applyServerConfig(normalized || baseUrl, useDemo);
      if (useDemo) {
        setServerSavedMsg('Switched to demo data.');
      }
    } catch (err) {
      setConnResult({
        ok: false,
        headline: err instanceof Error ? err.message : 'Invalid server address.',
      });
    }
  };

  const handleExportAll = async () => {
    const csv = await farmApi.exportCsv('eggs');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${settings.farmName.toLowerCase().replace(/\s+/g, '-')}-eggs-export.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold">{t.settingsPage.title}</h1>
        <p className="text-base text-[#5C4C44] dark:text-[#D5C8B8] mt-1">
          {t.settingsPage.subtitle}
        </p>
      </div>

      {/* Display, Text Size, Theme, Units & Language */}
      <section className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 sm:p-6 shadow-sm space-y-5">
        <h2 className="text-xl font-extrabold">{t.settingsPage.displaySection}</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="flex flex-col gap-1.5 text-sm font-bold">
            <span>{t.settingsPage.textSize}</span>
            <select
              value={settings.textSize}
              onChange={(e) => updateSettings({ textSize: e.target.value as TextSizeOption })}
              className="min-h-[48px] px-3 rounded-xl bg-[#FBF7EE] dark:bg-[#302923] border border-[#D8CCB8] dark:border-[#4A3F36]"
            >
              <option value="normal">{t.settingsPage.textSizes.normal}</option>
              <option value="large">{t.settingsPage.textSizes.large}</option>
              <option value="xlarge">{t.settingsPage.textSizes.xlarge}</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5 text-sm font-bold">
            <span>{t.settingsPage.language}</span>
            <select
              value={settings.language}
              onChange={(e) => updateSettings({ language: e.target.value as LanguageCode })}
              className="min-h-[48px] px-3 rounded-xl bg-[#FBF7EE] dark:bg-[#302923] border border-[#D8CCB8] dark:border-[#4A3F36]"
            >
              <option value="en">English</option>
              <option value="es">Español</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5 text-sm font-bold">
            <span>{t.settingsPage.unitsWeight}</span>
            <select
              value={settings.weightUnit}
              onChange={(e) => updateSettings({ weightUnit: e.target.value as WeightUnit })}
              className="min-h-[48px] px-3 rounded-xl bg-[#FBF7EE] dark:bg-[#302923] border border-[#D8CCB8] dark:border-[#4A3F36]"
            >
              <option value="g">Grams (g)</option>
              <option value="oz">Ounces (oz)</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5 text-sm font-bold">
            <span>{t.settingsPage.unitsTemp}</span>
            <select
              value={settings.tempUnit}
              onChange={(e) => updateSettings({ tempUnit: e.target.value as TempUnit })}
              className="min-h-[48px] px-3 rounded-xl bg-[#FBF7EE] dark:bg-[#302923] border border-[#D8CCB8] dark:border-[#4A3F36]"
            >
              <option value="C">Celsius (°C)</option>
              <option value="F">Fahrenheit (°F)</option>
            </select>
          </label>
        </div>

        <div className="space-y-1 pt-2 border-t border-[#E6DDD0] dark:border-[#3E352D]">
          <div>
            <GlassCheckbox
              checked={settings.theme === 'dark'}
              onChange={(checked) => updateSettings({ theme: checked ? 'dark' : 'light' })}
              label={t.settingsPage.darkMode}
            />
          </div>
          <div>
            <GlassCheckbox
              checked={settings.liveUpdates}
              onChange={(checked) => updateSettings({ liveUpdates: checked })}
              label={t.settingsPage.liveUpdates}
            />
          </div>
          <div>
            <GlassCheckbox
              checked={settings.alertSound}
              onChange={(checked) => updateSettings({ alertSound: checked })}
              label={t.settingsPage.alertSound}
            />
          </div>
        </div>
      </section>

      {/* Flock, Size Limits, Comfort Limits */}
      <form
        onSubmit={handleSaveFlock}
        className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 sm:p-6 shadow-sm space-y-5"
      >
        <h2 className="text-xl font-extrabold">{t.settingsPage.flockSection}</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1.5 text-sm font-bold">
            <span>Farm name</span>
            <input
              type="text"
              value={farmName}
              onChange={(e) => setFarmName(e.target.value)}
              className="min-h-[48px] px-3 rounded-xl bg-[#FBF7EE] dark:bg-[#302923] border border-[#D8CCB8] dark:border-[#4A3F36]"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-bold">
            <span>{t.settingsPage.henCount}</span>
            <input
              type="number"
              min={1}
              value={henCount}
              onChange={(e) => setHenCount(e.target.value)}
              className="min-h-[48px] px-3 rounded-xl bg-[#FBF7EE] dark:bg-[#302923] border border-[#D8CCB8] dark:border-[#4A3F36] tabular-nums"
            />
          </label>
        </div>

        <div>
          <h3 className="text-base font-extrabold mb-2">{t.settingsPage.sizeLimitsTitle}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="flex flex-col gap-1 text-sm font-bold">
              <span>Small up to (g)</span>
              <input
                type="number"
                value={smallMax}
                onChange={(e) => setSmallMax(e.target.value)}
                className="min-h-[48px] px-3 rounded-xl bg-[#FBF7EE] dark:bg-[#302923] border border-[#D8CCB8] dark:border-[#4A3F36] tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-bold">
              <span>Medium up to (g)</span>
              <input
                type="number"
                value={mediumMax}
                onChange={(e) => setMediumMax(e.target.value)}
                className="min-h-[48px] px-3 rounded-xl bg-[#FBF7EE] dark:bg-[#302923] border border-[#D8CCB8] dark:border-[#4A3F36] tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-bold">
              <span>Large up to (g)</span>
              <input
                type="number"
                value={largeMax}
                onChange={(e) => setLargeMax(e.target.value)}
                className="min-h-[48px] px-3 rounded-xl bg-[#FBF7EE] dark:bg-[#302923] border border-[#D8CCB8] dark:border-[#4A3F36] tabular-nums"
              />
            </label>
          </div>
        </div>

        <div>
          <h3 className="text-base font-extrabold mb-2">{t.settingsPage.comfortLimitsTitle}</h3>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <label className="flex flex-col gap-1 text-sm font-bold">
              <span>Min temp (°C)</span>
              <input
                type="number"
                value={tempMin}
                onChange={(e) => setTempMin(e.target.value)}
                className="min-h-[48px] px-3 rounded-xl bg-[#FBF7EE] dark:bg-[#302923] border border-[#D8CCB8] dark:border-[#4A3F36] tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-bold">
              <span>Max temp (°C)</span>
              <input
                type="number"
                value={tempMax}
                onChange={(e) => setTempMax(e.target.value)}
                className="min-h-[48px] px-3 rounded-xl bg-[#FBF7EE] dark:bg-[#302923] border border-[#D8CCB8] dark:border-[#4A3F36] tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-bold">
              <span>Min humidity (%)</span>
              <input
                type="number"
                value={humidityMin}
                onChange={(e) => setHumidityMin(e.target.value)}
                className="min-h-[48px] px-3 rounded-xl bg-[#FBF7EE] dark:bg-[#302923] border border-[#D8CCB8] dark:border-[#4A3F36] tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-bold">
              <span>Max humidity (%)</span>
              <input
                type="number"
                value={humidityMax}
                onChange={(e) => setHumidityMax(e.target.value)}
                className="min-h-[48px] px-3 rounded-xl bg-[#FBF7EE] dark:bg-[#302923] border border-[#D8CCB8] dark:border-[#4A3F36] tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-bold col-span-2 sm:col-span-1">
              <span>Light target (h)</span>
              <input
                type="number"
                value={lightTarget}
                onChange={(e) => setLightTarget(e.target.value)}
                className="min-h-[48px] px-3 rounded-xl bg-[#FBF7EE] dark:bg-[#302923] border border-[#D8CCB8] dark:border-[#4A3F36] tabular-nums"
              />
            </label>
          </div>
        </div>

        {flockError && (
          <div role="alert" className="p-3 rounded-xl bg-[#FCEAE6] text-[#9E3520] font-bold text-sm">
            {flockError}
          </div>
        )}
        {flockMessage && (
          <div role="status" className="p-3 rounded-xl bg-[#E5F2E8] text-[#2F5739] font-bold text-sm">
            {flockMessage}
          </div>
        )}

        <button
          type="submit"
          className="min-h-[48px] px-6 py-2.5 rounded-xl bg-[#4F7F5B] hover:bg-[#3B6646] text-white font-bold"
        >
          {t.common.save}
        </button>
      </form>

      {/* Connect to your farm server */}
      <section className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Server className="w-6 h-6 text-[#4F7F5B]" aria-hidden="true" />
          <h2 className="text-xl font-extrabold">{t.settingsPage.serverSection}</h2>
        </div>

        <label className="flex flex-col gap-1.5 text-sm font-bold">
          <span>{t.settingsPage.serverAddress}</span>
          <input
            type="text"
            value={serverInput}
            onChange={(e) => setServerInput(e.target.value)}
            placeholder={t.settingsPage.serverPlaceholder}
            className="min-h-[48px] px-4 rounded-xl bg-[#FBF7EE] dark:bg-[#302923] border border-[#D8CCB8] dark:border-[#4A3F36] text-base font-semibold"
          />
        </label>

        <div>
          <GlassCheckbox
            checked={useDemo}
            onChange={setUseDemo}
            label={t.settingsPage.useDemoData}
          />
        </div>

        {connResult && (
          <div
            role="status"
            className={`p-4 rounded-xl text-sm ${
              connResult.ok
                ? 'bg-[#E5F2E8] dark:bg-[#243B2A] border border-[#4F7F5B] text-[#2F5739] dark:text-[#98D4A6]'
                : 'bg-[#FCEAE6] dark:bg-[#3B211C] border border-[#E8B8AE] dark:border-[#7A3B2E] text-[#9E3520] dark:text-[#F19986]'
            }`}
          >
            <div className="font-extrabold flex items-center gap-2 text-base">
              {connResult.ok ? (
                <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
              ) : (
                <WifiOff className="w-5 h-5 shrink-0" aria-hidden="true" />
              )}
              <span>{connResult.headline}</span>
            </div>
            {connResult.reasons && connResult.reasons.length > 0 && (
              <ul className="mt-2 list-disc list-inside space-y-1">
                {connResult.reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            )}
            {connResult.mixedContentFix && (
              <p className="mt-2 font-bold">{connResult.mixedContentFix}</p>
            )}
          </div>
        )}

        {serverSavedMsg && (
          <div role="status" className="p-3 rounded-xl bg-[#E5F2E8] text-[#2F5739] font-bold text-sm">
            {serverSavedMsg}
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={testingConn}
            onClick={handleTestConnection}
            className="min-h-[48px] px-5 py-2.5 rounded-xl border border-[#4F7F5B] text-[#3B6646] dark:text-[#86C495] font-bold hover:bg-[#4F7F5B]/10 disabled:opacity-50"
          >
            {testingConn ? t.settingsPage.testing : t.settingsPage.testConnection}
          </button>

          <button
            type="button"
            onClick={handleSaveServer}
            className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#4F7F5B] hover:bg-[#3B6646] text-white font-bold"
          >
            {t.settingsPage.saveServer}
          </button>
        </div>
      </section>

      {/* Export & Install */}
      <section className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold">{t.settingsPage.exportSection}</h2>
          <p className="text-sm text-[#5C4C44] dark:text-[#D5C8B8] mt-1">
            Download a spreadsheet-ready CSV copy of your farm egg records.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExportAll}
            className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#F2B84B] hover:bg-[#E0A73A] text-[#3B2F2A] font-extrabold inline-flex items-center gap-2"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>{t.settingsPage.exportAll}</span>
          </button>
          <PWAInstallButton variant="full" />
        </div>
      </section>

      {/* Help and Contact + About */}
      <section className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="space-y-2">
          <h2 className="text-xl font-extrabold">{t.settingsPage.helpSection}</h2>
          <p className="text-base text-[#5C4C44] dark:text-[#D5C8B8]">
            {APP_NAME} · Version 1.0 · Calm poultry monitoring built for sunlit coops and phones.
          </p>
        </div>
        <SocialGrid />
      </section>
    </div>
  );
};

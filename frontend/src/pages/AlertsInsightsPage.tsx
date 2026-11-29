import React, { useEffect, useState } from 'react';
import { AlertCircle, AlertTriangle, Info, Lightbulb } from 'lucide-react';
import { farmApi } from '../api/client';
import { GlassCheckbox } from '../components/GlassCheckbox';
import { HourglassLoader } from '../components/HourglassLoader';
import { EmptyPanel, ErrorPanel } from '../components/StatePanels';
import { useFarmApp } from '../hooks/useFarmApp';
import { useI18n } from '../i18n';
import type { AlertItem, AlertSeverity, InsightItem } from '../types';
import { formatLocalDateTime } from '../utils/calculations';

export const AlertsInsightsPage: React.FC = () => {
  const { liveTick, refreshAlertsCount } = useFarmApp();
  const { t } = useI18n();

  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [insights, setInsights] = useState<InsightItem[]>([]);
  const [filter, setFilter] = useState<'open' | 'done' | 'all'>('open');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setError(null);
    try {
      const [alertRes, insightRes] = await Promise.all([
        farmApi.getAlerts(),
        farmApi.getInsights(),
      ]);
      setAlerts(alertRes);
      setInsights(insightRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.errorSubtitle);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveTick]);

  const handleToggleAlert = async (alert: AlertItem, nextDone: boolean) => {
    setAlerts((prev) =>
      prev.map((a) => (a.id === alert.id ? { ...a, acknowledged: nextDone } : a))
    );
    try {
      await farmApi.ackAlert(alert.id, nextDone);
      await refreshAlertsCount();
    } catch {
      load();
    }
  };

  const filteredAlerts = alerts.filter((a) => {
    if (filter === 'open') return !a.acknowledged;
    if (filter === 'done') return a.acknowledged;
    return true;
  });

  const severityDisplay = (sev: AlertSeverity) => {
    if (sev === 'urgent') {
      return {
        icon: AlertTriangle,
        text: t.alertsPage.severity.urgent,
        cls: 'text-[#B9442D] dark:text-[#E07058]',
      };
    }
    if (sev === 'warning') {
      return {
        icon: AlertCircle,
        text: t.alertsPage.severity.warning,
        cls: 'text-[#9A6715] dark:text-[#F2B84B]',
      };
    }
    return {
      icon: Info,
      text: t.alertsPage.severity.info,
      cls: 'text-[#376A87] dark:text-[#6CAAD0]',
    };
  };

  if (loading && alerts.length === 0 && insights.length === 0) {
    return <HourglassLoader size="lg" caption={t.common.loadingEggs} />;
  }

  if (error && alerts.length === 0) {
    return <ErrorPanel title={t.common.errorTitle} message={error} retryLabel={t.common.retry} onRetry={load} />;
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold">{t.alertsPage.title}</h1>
        <p className="text-base text-[#5C4C44] dark:text-[#D5C8B8] mt-1">
          {t.alertsPage.subtitle}
        </p>
      </div>

      {/* Alerts Section */}
      <section aria-label={t.alertsPage.alertsSection} className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-xl font-extrabold">{t.alertsPage.alertsSection}</h2>

          <div className="flex gap-1.5 p-1.5 rounded-xl bg-white dark:bg-[#26211D] border border-[#E6DDD0] dark:border-[#3E352D] self-start sm:self-auto">
            {(
              [
                { key: 'open', label: t.alertsPage.filterOpen },
                { key: 'done', label: t.alertsPage.filterDone },
                { key: 'all', label: t.alertsPage.filterAll },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setFilter(opt.key)}
                aria-pressed={filter === opt.key}
                className={`min-h-[44px] px-4 py-1.5 rounded-lg text-sm font-bold transition-colors ${
                  filter === opt.key
                    ? 'bg-[#4F7F5B] text-white'
                    : 'text-[#3B2F2A] dark:text-[#F5EFE6] hover:bg-[#F4EFE2] dark:hover:bg-[#302923]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {filteredAlerts.length === 0 ? (
          <EmptyPanel message={t.alertsPage.emptyAlerts} />
        ) : (
          <div className="space-y-4">
            {filteredAlerts.map((alert) => {
              const sev = severityDisplay(alert.severity);
              const SevIcon = sev.icon;
              return (
                <article
                  key={alert.id}
                  className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`inline-flex items-center gap-1.5 font-extrabold text-sm ${sev.cls}`}>
                      <SevIcon className="w-5 h-5" aria-hidden="true" />
                      <span>{sev.text}</span>
                    </span>
                    <span className="text-sm font-bold text-[#5C4C44] dark:text-[#D5C8B8] tabular-nums">
                      {alert.metricBadge} · {formatLocalDateTime(alert.timestamp)}
                    </span>
                  </div>

                  <h3 className="mt-2 text-lg font-extrabold">{alert.title}</h3>
                  <p className="mt-1 text-base text-[#5C4C44] dark:text-[#D5C8B8]">
                    {alert.explanation}
                  </p>
                  <p className="mt-2 text-base font-bold">
                    Suggested action: {alert.suggestedAction}
                  </p>

                  <div className="mt-3 pt-3 border-t border-[#E6DDD0] dark:border-[#3E352D]">
                    <GlassCheckbox
                      checked={alert.acknowledged}
                      onChange={(checked) => handleToggleAlert(alert, checked)}
                      label={t.alertsPage.markDone}
                    />
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Ranked Insights Section */}
      <section id="insights" aria-label={t.alertsPage.insightsSection} className="space-y-4">
        <h2 className="text-xl font-extrabold">{t.alertsPage.insightsSection}</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {insights.map((ins) => (
            <article
              key={ins.id}
              className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 shadow-sm flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#3B6646] dark:text-[#86C495]">
                    <Lightbulb className="w-4 h-4" aria-hidden="true" />
                    <span>Insight #{ins.rank}</span>
                  </span>
                  <span className="text-sm font-extrabold tabular-nums text-[#3B2F2A] dark:text-[#F5EFE6]">
                    {ins.metricValue}
                  </span>
                </div>
                <h3 className="mt-2 text-lg font-extrabold">{ins.title}</h3>
                <p className="mt-1.5 text-base text-[#5C4C44] dark:text-[#D5C8B8]">
                  {ins.explanation}
                </p>
              </div>
              <p className="mt-3 pt-3 border-t border-[#E6DDD0] dark:border-[#3E352D] text-sm font-bold">
                Suggested action: {ins.suggestedAction}
              </p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
};

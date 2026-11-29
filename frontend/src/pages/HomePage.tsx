import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Clock,
  Droplets,
  Egg,
  Lightbulb,
  Scale,
  Sun,
  Thermometer,
} from 'lucide-react';
import { farmApi } from '../api/client';
import {
  CoopComfortHenFace,
  EggTrayGrid,
  QualityEggIcon,
} from '../components/FarmIllustrations';
import { Hint } from '../components/Hint';
import { HourglassLoader } from '../components/HourglassLoader';
import { MainAnalyticsChart } from '../components/MainAnalyticsChart';
import { QualityBreakdownSection } from '../components/QualityBreakdownSection';
import { RecordsDataTable } from '../components/RecordsDataTable';
import { ErrorPanel } from '../components/StatePanels';
import { getDailyTipAndFact } from '../data/tips';
import { useFarmApp } from '../hooks/useFarmApp';
import { useI18n } from '../i18n';
import type {
  AlertItem,
  DashboardToday,
  InsightItem,
  TimeRange,
  TimeseriesMetric,
} from '../types';
import {
  convertTemp,
  convertWeight,
  formatLocalTime,
  getGreetingKey,
} from '../utils/calculations';

export const HomePage: React.FC = () => {
  const { settings, liveTick } = useFarmApp();
  const { t, format } = useI18n();

  const [dashboard, setDashboard] = useState<DashboardToday | null>(null);
  const [insights, setInsights] = useState<InsightItem[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [chartRange, setChartRange] = useState<TimeRange>('day');
  const [chartMetric, setChartMetric] = useState<TimeseriesMetric>('eggs');

  const loadHome = async () => {
    setError(null);
    try {
      const [dashRes, insRes, alertRes] = await Promise.all([
        farmApi.getDashboardToday(),
        farmApi.getInsights(),
        farmApi.getAlerts(),
      ]);
      setDashboard(dashRes);
      setInsights(insRes);
      setAlerts(alertRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.errorSubtitle);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHome();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveTick]);

  const now = new Date();
  const greetingKey = getGreetingKey(now.getHours());
  const dateLabel = now.toLocaleDateString([], {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
  const { tip, fact } = getDailyTipAndFact(now);

  if (loading && !dashboard) {
    return (
      <div className="py-12">
        <HourglassLoader size="lg" caption={t.common.loadingEggs} />
      </div>
    );
  }

  if (error && !dashboard) {
    return <ErrorPanel title={t.common.errorTitle} message={error} retryLabel={t.common.retry} onRetry={loadHome} />;
  }

  if (!dashboard) return null;

  const avgWeightFormatted = convertWeight(dashboard.avgWeightG, settings.weightUnit).formatted;
  const tempFormatted = convertTemp(dashboard.environment.temperatureC, settings.tempUnit).formatted;

  const totalQualityCount = Math.max(1, dashboard.eggsToday);
  const goodCount = Math.max(
    0,
    dashboard.eggsToday - dashboard.dirtyCount - dashboard.crackedCount - dashboard.misshapenCount
  );
  const goodPct = Math.round((goodCount / totalQualityCount) * 100);
  const dirtyPct = Math.round((dashboard.dirtyCount / totalQualityCount) * 100);
  const crackedPct = Math.round((dashboard.crackedCount / totalQualityCount) * 100);

  const openAlerts = alerts.filter((a) => !a.acknowledged);
  const topActionCards = [
    ...openAlerts.slice(0, 2).map((a) => ({
      id: a.id,
      kind: 'alert' as const,
      title: a.title,
      body: a.explanation,
      action: a.suggestedAction,
      badge: a.metricBadge,
      urgent: a.severity === 'urgent',
    })),
    ...insights.slice(0, 3).map((i) => ({
      id: i.id,
      kind: 'insight' as const,
      title: i.title,
      body: i.explanation,
      action: i.suggestedAction,
      badge: i.metricValue,
      urgent: false,
    })),
  ].slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Greeting & Date */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <p className="text-sm font-bold text-[#3B6646] dark:text-[#86C495]">{dateLabel}</p>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#3B2F2A] dark:text-[#F5EFE6]">
            {t.greetings[greetingKey]}
          </h1>
        </div>
        <p className="text-base font-bold text-[#5C4C44] dark:text-[#D5C8B8]">
          {t.home.pageTitle}
        </p>
      </div>

      {/* Six Headline Cards */}
      <section aria-label="Today's farm summary" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* 1. Eggs today */}
        <article className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-base font-bold text-[#5C4C44] dark:text-[#D5C8B8]">
              <Egg className="w-5 h-5 text-[#4F7F5B]" aria-hidden="true" />
              <span>{t.home.eggsToday}</span>
            </div>
            <Hint text={t.hints.henDayPct} label="About hen-day percentage" />
          </div>
          <div className="mt-3 flex items-baseline gap-3">
            <span className="text-4xl font-extrabold tabular-nums text-[#3B2F2A] dark:text-[#F5EFE6]">
              {dashboard.eggsToday}
            </span>
            <span
              className={`text-sm font-extrabold tabular-nums ${
                dashboard.changePctVsYesterday >= 0
                  ? 'text-[#3B6646] dark:text-[#86C495]'
                  : 'text-[#B9442D] dark:text-[#E07058]'
              }`}
            >
              {dashboard.changePctVsYesterday >= 0 ? '+' : ''}
              {dashboard.changePctVsYesterday}% {t.home.vsYesterday}
            </span>
          </div>
          <p className="mt-2 text-sm font-bold text-[#5C4C44] dark:text-[#D5C8B8] tabular-nums">
            {t.home.henDayRate}: {dashboard.henDayPct}% ({dashboard.henCount} hens)
          </p>
        </article>

        {/* 2. Average weight */}
        <article className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-base font-bold text-[#5C4C44] dark:text-[#D5C8B8]">
              <Scale className="w-5 h-5 text-[#4F7F5B]" aria-hidden="true" />
              <span>{t.home.avgWeight}</span>
            </div>
            <Hint text={t.hints.sizeGrades} label="About egg size grades" />
          </div>
          <div className="mt-3 text-4xl font-extrabold tabular-nums text-[#3B2F2A] dark:text-[#F5EFE6]">
            {avgWeightFormatted}
          </div>
          <p className="mt-2 text-sm font-bold text-[#5C4C44] dark:text-[#D5C8B8]">
            {t.eggSizes.medium}: {dashboard.gradeCounts.medium} · {t.eggSizes.large}: {dashboard.gradeCounts.large}
          </p>
        </article>

        {/* 3. Good-quality eggs % */}
        <article className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-base font-bold text-[#5C4C44] dark:text-[#D5C8B8]">
              <QualityEggIcon quality="good" className="w-5 h-6" />
              <span>{t.home.goodQuality}</span>
            </div>
            <Hint text={t.hints.qualityScore} label="About egg quality score" />
          </div>
          <div className="mt-3 text-4xl font-extrabold tabular-nums text-[#3B6646] dark:text-[#86C495]">
            {dashboard.goodQualityPct}%
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm font-bold text-[#5C4C44] dark:text-[#D5C8B8]">
            <span className="inline-flex items-center gap-1">
              <QualityEggIcon quality="dirty" className="w-4 h-5" />
              {dashboard.dirtyCount} {t.eggQuality.dirty.toLowerCase()}
            </span>
            <span className="inline-flex items-center gap-1">
              <QualityEggIcon quality="cracked" className="w-4 h-5" />
              {dashboard.crackedCount} {t.eggQuality.cracked.toLowerCase()}
            </span>
          </div>
        </article>

        {/* 4. Last collection time */}
        <article className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center gap-2 text-base font-bold text-[#5C4C44] dark:text-[#D5C8B8]">
            <Clock className="w-5 h-5 text-[#4F7F5B]" aria-hidden="true" />
            <span>{t.home.lastCollection}</span>
          </div>
          <div>
            <div className="text-3xl sm:text-4xl font-extrabold tabular-nums text-[#3B2F2A] dark:text-[#F5EFE6]">
              {dashboard.lastCollectionAt ? formatLocalTime(dashboard.lastCollectionAt) : t.home.noCollectionYet}
            </div>
            <p className="mt-2 text-sm font-bold text-[#5C4C44] dark:text-[#D5C8B8]">
              {dashboard.trayCount > 0
                ? `${dashboard.trayCount} eggs waiting on current tray`
                : 'Current tray is empty and ready'}
            </p>
          </div>
          <Link
            to="/collections"
            className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-extrabold text-[#3B6646] dark:text-[#86C495] hover:underline"
          >
            <span>{t.nav.collections}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </article>

        {/* 5. Tray fill as 6x5 egg tray */}
        <article className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2 mb-2">
            <div>
              <div className="text-base font-bold text-[#5C4C44] dark:text-[#D5C8B8]">
                {t.home.trayFill}
              </div>
              <div className="text-lg font-extrabold tabular-nums text-[#3B2F2A] dark:text-[#F5EFE6]">
                {dashboard.trayFillPct}% ·{' '}
                <span className="text-sm font-bold text-[#5C4C44] dark:text-[#D5C8B8]">
                  {format(t.home.trayCups, {
                    count: dashboard.trayCount,
                    capacity: dashboard.trayCapacity,
                  })}
                </span>
              </div>
            </div>
            <Hint text={t.hints.trayFill} label="About egg tray fill" />
          </div>
          <EggTrayGrid filled={dashboard.trayCount} capacity={dashboard.trayCapacity} />
        </article>

        {/* 6. Coop comfort hen face + numbers */}
        <article className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="text-base font-bold text-[#5C4C44] dark:text-[#D5C8B8]">
              {t.home.coopComfort}
            </div>
            <Hint text={t.hints.tempStatus} label="About coop comfort" />
          </div>
          <div className="flex items-center gap-4">
            <CoopComfortHenFace state={dashboard.environment.comfort} className="w-16 h-16 shrink-0" />
            <div>
              <div className="text-2xl sm:text-3xl font-extrabold text-[#3B2F2A] dark:text-[#F5EFE6]">
                {t.comfort[dashboard.environment.comfort]}
              </div>
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm font-bold text-[#5C4C44] dark:text-[#D5C8B8] tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <Thermometer className="w-4 h-4 text-[#4F7F5B]" aria-hidden="true" />
                  {tempFormatted}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Droplets className="w-4 h-4 text-[#376A87]" aria-hidden="true" />
                  {dashboard.environment.humidityPct}%
                </span>
                <span className="inline-flex items-center gap-1">
                  <Sun className="w-4 h-4 text-[#C4891F]" aria-hidden="true" />
                  {dashboard.environment.lightHoursToday}h
                </span>
              </div>
            </div>
          </div>
          <p className="text-sm font-bold text-[#5C4C44] dark:text-[#D5C8B8] tabular-nums">
            {t.coopPage.comfortRange}: {convertTemp(settings.comfortLimits.tempMinC, settings.tempUnit, 0).formatted} – {convertTemp(settings.comfortLimits.tempMaxC, settings.tempUnit, 0).formatted} · {settings.comfortLimits.humidityMinPct}–{settings.comfortLimits.humidityMaxPct}%
          </p>
        </article>
      </section>

      {/* THE MAIN GRAPH */}
      <MainAnalyticsChart
        range={chartRange}
        onRangeChange={setChartRange}
        metric={chartMetric}
        onMetricChange={setChartMetric}
        refreshSignal={liveTick}
      />

      {/* Quality Summary Bars */}
      <section className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 sm:p-6 shadow-sm">
        <h2 className="text-xl font-extrabold text-[#3B2F2A] dark:text-[#F5EFE6] mb-4">
          {t.home.qualitySummary}
        </h2>
        <div className="space-y-3">
          {[
            { key: 'good' as const, label: t.eggQuality.good, count: goodCount, pct: goodPct, color: 'bg-[#4F7F5B]' },
            { key: 'dirty' as const, label: t.eggQuality.dirty, count: dashboard.dirtyCount, pct: dirtyPct, color: 'bg-[#F2B84B]' },
            { key: 'cracked' as const, label: t.eggQuality.cracked, count: dashboard.crackedCount, pct: crackedPct, color: 'bg-[#C8553D]' },
          ].map((row) => (
            <div key={row.key} className="space-y-1">
              <div className="flex items-center justify-between text-base font-bold">
                <span className="inline-flex items-center gap-2">
                  <QualityEggIcon quality={row.key} className="w-5 h-6" />
                  <span>{row.label}</span>
                </span>
                <span className="tabular-nums">
                  {row.count} ({row.pct}%)
                </span>
              </div>
              <div className="w-full h-3.5 rounded-full bg-[#F4EFE2] dark:bg-[#302923] overflow-hidden">
                <div
                  className={`h-full rounded-full ${row.color}`}
                  style={{ width: `${Math.max(row.count > 0 ? 3 : 0, row.pct)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Quality Breakdown on Same Time Axis */}
      <QualityBreakdownSection range={chartRange} refreshSignal={liveTick} />

      {/* Top 3 Insights & Alerts + Farm Tip & Egg Fact */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 sm:p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="text-xl font-extrabold text-[#3B2F2A] dark:text-[#F5EFE6]">
              {t.home.topInsightsAndAlerts}
            </h2>
            <Link
              to="/alerts"
              className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-extrabold text-[#3B6646] dark:text-[#86C495] hover:underline"
            >
              <span>{t.home.viewAllAlerts}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="space-y-3">
            {topActionCards.map((card) => (
              <article
                key={card.id}
                className="p-4 rounded-xl bg-[#FBF7EE] dark:bg-[#302923] border border-[#E6DDD0] dark:border-[#3E352D]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-extrabold text-base text-[#3B2F2A] dark:text-[#F5EFE6] inline-flex items-center gap-2">
                    {card.kind === 'alert' ? (
                      <AlertCircle
                        className={`w-5 h-5 shrink-0 ${
                          card.urgent ? 'text-[#B9442D]' : 'text-[#9A6715]'
                        }`}
                        aria-hidden="true"
                      />
                    ) : (
                      <Lightbulb className="w-5 h-5 shrink-0 text-[#4F7F5B]" aria-hidden="true" />
                    )}
                    <span>{card.title}</span>
                  </h3>
                  <span className="text-xs font-extrabold text-[#3B6646] dark:text-[#86C495]">
                    {card.badge}
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-[#5C4C44] dark:text-[#D5C8B8]">{card.body}</p>
                <p className="mt-2 text-sm font-bold text-[#3B2F2A] dark:text-[#F5EFE6]">
                  Next step: {card.action}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* Farm Tip of the Day + Did You Know */}
        <aside className="space-y-4">
          <div className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-extrabold text-[#3B6646] dark:text-[#86C495]">
              <Lightbulb className="w-5 h-5" aria-hidden="true" />
              <span>{t.home.farmTipTitle}</span>
            </div>
            <h3 className="mt-2 text-lg font-extrabold text-[#3B2F2A] dark:text-[#F5EFE6]">
              {tip.title}
            </h3>
            <p className="mt-2 text-base text-[#5C4C44] dark:text-[#D5C8B8] leading-relaxed">
              {tip.body}
            </p>
          </div>

          <div className="bg-[#FDF3DC] dark:bg-[#3A2E1A] rounded-2xl border border-[#F2B84B]/60 p-5 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-extrabold text-[#3B2F2A] dark:text-[#F5EFE6]">
              <Egg className="w-5 h-5 text-[#9A6715] dark:text-[#F2B84B]" aria-hidden="true" />
              <span>{t.home.didYouKnowTitle}</span>
            </div>
            <p className="mt-2 text-base font-semibold text-[#3B2F2A] dark:text-[#F5EFE6] leading-relaxed">
              {fact.fact}
            </p>
          </div>
        </aside>
      </div>

      {/* Underlying Records Data Table */}
      <RecordsDataTable range={chartRange} refreshSignal={liveTick} />
    </div>
  );
};

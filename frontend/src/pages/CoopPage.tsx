import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Droplets, Sun, Thermometer } from 'lucide-react';
import { farmApi } from '../api/client';
import { CoopComfortHenFace } from '../components/FarmIllustrations';
import { Hint } from '../components/Hint';
import { HourglassLoader } from '../components/HourglassLoader';
import { MainAnalyticsChart } from '../components/MainAnalyticsChart';
import { ErrorPanel } from '../components/StatePanels';
import { useFarmApp } from '../hooks/useFarmApp';
import { useI18n } from '../i18n';
import type { CoopEnvironment, TimeRange, TimeseriesMetric } from '../types';
import { convertTemp } from '../utils/calculations';

export const CoopPage: React.FC = () => {
  const { settings, liveTick } = useFarmApp();
  const { t } = useI18n();

  const [env, setEnv] = useState<CoopEnvironment | null>(null);
  const [lightPoints, setLightPoints] = useState<{ label: string; value: number }[]>([]);
  const [range, setRange] = useState<TimeRange>('day');
  const [metric, setMetric] = useState<TimeseriesMetric>('temperature');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setError(null);
    try {
      const [latest, lightSeries] = await Promise.all([
        farmApi.getEnvironmentLatest(),
        farmApi.getTimeseries({ metric: 'light_hours', range: 'week' }),
      ]);
      setEnv(latest);
      setLightPoints(lightSeries.points.map((p) => ({ label: p.label, value: p.value })));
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

  if (loading && !env) {
    return <HourglassLoader size="lg" caption={t.common.loadingEggs} />;
  }

  if (error && !env) {
    return <ErrorPanel title={t.common.errorTitle} message={error} retryLabel={t.common.retry} onRetry={load} />;
  }

  if (!env) return null;

  const minTempStr = convertTemp(settings.comfortLimits.tempMinC, settings.tempUnit, 0).formatted;
  const maxTempStr = convertTemp(settings.comfortLimits.tempMaxC, settings.tempUnit, 0).formatted;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold">{t.coopPage.title}</h1>
        <p className="text-base text-[#5C4C44] dark:text-[#D5C8B8] mt-1">
          {t.coopPage.subtitle}
        </p>
      </div>

      {/* Live Coop Comfort & Sensor Status Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 shadow-sm flex items-center gap-4">
          <CoopComfortHenFace state={env.comfort} className="w-16 h-16 shrink-0" />
          <div>
            <div className="text-sm font-bold text-[#5C4C44] dark:text-[#D5C8B8]">
              {t.home.coopComfort}
            </div>
            <div className="text-2xl font-extrabold">{t.comfort[env.comfort]}</div>
          </div>
        </article>

        <article className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2 font-bold text-[#5C4C44] dark:text-[#D5C8B8]">
              <Thermometer className="w-5 h-5 text-[#4F7F5B]" aria-hidden="true" />
              <span>{t.comfort.temperature}</span>
            </div>
            <Hint text={t.hints.tempStatus} label="About coop temperature range" />
          </div>
          <div className="mt-2 text-3xl font-extrabold tabular-nums">
            {convertTemp(env.temperatureC, settings.tempUnit).formatted}
          </div>
          <p className="mt-1 text-sm font-semibold text-[#5C4C44] dark:text-[#D5C8B8]">
            {t.coopPage.comfortRange}: {minTempStr} – {maxTempStr}
          </p>
        </article>

        <article className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2 font-bold text-[#5C4C44] dark:text-[#D5C8B8]">
              <Droplets className="w-5 h-5 text-[#376A87]" aria-hidden="true" />
              <span>{t.comfort.humidity}</span>
            </div>
            <Hint text={t.hints.humidityStatus} label="About coop humidity range" />
          </div>
          <div className="mt-2 text-3xl font-extrabold tabular-nums">{env.humidityPct}%</div>
          <p className="mt-1 text-sm font-semibold text-[#5C4C44] dark:text-[#D5C8B8]">
            {t.coopPage.comfortRange}: {settings.comfortLimits.humidityMinPct}% –{' '}
            {settings.comfortLimits.humidityMaxPct}%
          </p>
        </article>

        <article className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2 font-bold text-[#5C4C44] dark:text-[#D5C8B8]">
              <Sun className="w-5 h-5 text-[#C4891F]" aria-hidden="true" />
              <span>{t.comfort.light}</span>
            </div>
            <Hint text={t.hints.lightStatus} label="About coop light hours" />
          </div>
          <div className="mt-2 text-3xl font-extrabold tabular-nums">
            {env.lightHoursToday} / {settings.comfortLimits.lightTargetHours} hrs
          </div>
          <p className="mt-1 text-sm font-semibold text-[#5C4C44] dark:text-[#D5C8B8] tabular-nums">
            Now: {env.lightLux} lux
          </p>
        </article>
      </section>

      {/* Reused Main Graph for Coop History */}
      <MainAnalyticsChart
        title={t.coopPage.historyTitle}
        range={range}
        onRangeChange={setRange}
        metric={metric}
        onMetricChange={setMetric}
        allowedMetrics={['temperature', 'humidity', 'light_hours', 'eggs']}
        refreshSignal={liveTick}
      />

      {/* Daily Light Hours vs Target */}
      <section className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 sm:p-6 shadow-sm">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h2 className="text-xl font-extrabold">{t.coopPage.lightVsTarget}</h2>
          <span className="text-sm font-bold text-[#5C4C44] dark:text-[#D5C8B8] tabular-nums">
            Target: {settings.comfortLimits.lightTargetHours} hrs/day
          </span>
        </div>

        <div className="w-full h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={lightPoints} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E6DDD0" />
              <XAxis dataKey="label" tick={{ fill: '#5C4C44', fontSize: 13, fontWeight: 700 }} />
              <YAxis domain={[0, 18]} tick={{ fill: '#5C4C44', fontSize: 13, fontWeight: 700 }} width={36} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#26211D',
                  borderColor: '#3E352D',
                  borderRadius: '12px',
                  color: '#F5EFE6',
                  fontWeight: 700,
                }}
              />
              <ReferenceLine
                y={settings.comfortLimits.lightTargetHours}
                stroke="#4F7F5B"
                strokeDasharray="6 4"
                strokeWidth={2}
              />
              <Bar dataKey="value" name={t.chart.metrics.light_hours} fill="#F2B84B" radius={[8, 8, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { farmApi } from '../api/client';
import { QualityEggIcon, SizeGradesEggs } from '../components/FarmIllustrations';
import { Hint } from '../components/Hint';
import { HourglassLoader } from '../components/HourglassLoader';
import { QualityBreakdownSection } from '../components/QualityBreakdownSection';
import { ErrorPanel } from '../components/StatePanels';
import { useFarmApp } from '../hooks/useFarmApp';
import { useI18n } from '../i18n';
import type {
  EggRecord,
  EggSize,
  QualityTrendPoint,
  TimeRange,
} from '../types';
import { convertWeight, formatLocalTime } from '../utils/calculations';

const RANGES: TimeRange[] = ['day', 'week', 'month', 'year'];

export const QualityPage: React.FC = () => {
  const { settings, liveTick } = useFarmApp();
  const { t } = useI18n();

  const [range, setRange] = useState<TimeRange>('week');
  const [gradeCounts, setGradeCounts] = useState<Record<EggSize, number>>({
    small: 0,
    medium: 0,
    large: 0,
    xl: 0,
  });
  const [trend, setTrend] = useState<QualityTrendPoint[]>([]);
  const [photos, setPhotos] = useState<EggRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [grades, trendRes, eggsRes] = await Promise.all([
        farmApi.getGradeDistribution(),
        farmApi.getQualityTrend(range),
        farmApi.getEggs({ limit: 12, offset: 0, sort: 'timestamp', order: 'desc' }),
      ]);
      const nextCounts: Record<EggSize, number> = { small: 0, medium: 0, large: 0, xl: 0 };
      for (const g of grades) nextCounts[g.size] = g.count;
      setGradeCounts(nextCounts);
      setTrend(trendRes);
      setPhotos(eggsRes.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.errorSubtitle);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, liveTick]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold">{t.qualityPage.title}</h1>
          <p className="text-base text-[#5C4C44] dark:text-[#D5C8B8] mt-1">
            {t.qualityPage.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 p-1.5 rounded-xl bg-white dark:bg-[#26211D] border border-[#E6DDD0] dark:border-[#3E352D]">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              aria-pressed={range === r}
              className={`min-h-[44px] px-3.5 py-2 rounded-lg text-sm font-bold transition-colors ${
                range === r
                  ? 'bg-[#4F7F5B] text-white'
                  : 'text-[#3B2F2A] dark:text-[#F5EFE6] hover:bg-[#F4EFE2] dark:hover:bg-[#302923]'
              }`}
            >
              {t.chart.ranges[r]}
            </button>
          ))}
        </div>
      </div>

      {/* Size Grades with 4 Increasing Eggs */}
      <section className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 sm:p-6 shadow-sm">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h2 className="text-xl font-extrabold">{t.qualityPage.sizeBreakdown}</h2>
          <Hint text={t.hints.sizeGrades} label="About egg size grades" />
        </div>
        <SizeGradesEggs counts={gradeCounts} labels={t.eggSizes} />
      </section>

      {/* Stacked Breakdown on Same Time Axis */}
      <QualityBreakdownSection range={range} refreshSignal={liveTick} />

      {/* Quality Score Trend */}
      <section className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 sm:p-6 shadow-sm">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h2 className="text-xl font-extrabold">{t.qualityPage.scoreTrendTitle}</h2>
          <Hint text={t.hints.qualityScore} label="About quality score" />
        </div>

        {loading && trend.length === 0 ? (
          <HourglassLoader size="sm" caption={t.common.loadingEggs} />
        ) : error ? (
          <ErrorPanel title={t.common.errorTitle} message={error} retryLabel={t.common.retry} onRetry={load} />
        ) : (
          <div className="w-full h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6DDD0" />
                <XAxis dataKey="label" tick={{ fill: '#5C4C44', fontSize: 13, fontWeight: 700 }} />
                <YAxis domain={[50, 100]} tick={{ fill: '#5C4C44', fontSize: 13, fontWeight: 700 }} width={40} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#26211D',
                    borderColor: '#3E352D',
                    borderRadius: '12px',
                    color: '#F5EFE6',
                    fontWeight: 700,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="score"
                  name={t.eggsPage.qualityScore}
                  stroke="#4F7F5B"
                  strokeWidth={3}
                  dot={{ r: 4, fill: '#4F7F5B' }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Latest Egg Photo Gallery */}
      <section className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 sm:p-6 shadow-sm">
        <h2 className="text-xl font-extrabold">{t.qualityPage.photoGalleryTitle}</h2>
        <p className="text-sm font-semibold text-[#5C4C44] dark:text-[#D5C8B8] mt-1 mb-4">
          {t.qualityPage.photoGalleryNote}
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {photos.map((egg) => {
            const borderClass =
              egg.quality === 'cracked'
                ? 'border-3 border-[#C8553D]'
                : egg.quality === 'dirty'
                  ? 'border-3 border-[#F2B84B]'
                  : 'border border-[#E6DDD0] dark:border-[#3E352D]';

            return (
              <figure
                key={egg.id}
                className={`rounded-2xl bg-[#FBF7EE] dark:bg-[#302923] p-3 ${borderClass}`}
              >
                <img
                  src={egg.imageUrl}
                  alt={`${t.eggQuality[egg.quality]} ${t.eggSizes[egg.size]} egg`}
                  referrerPolicy="no-referrer"
                  className="w-full h-32 object-cover rounded-xl"
                />
                <figcaption className="mt-2.5 flex items-center justify-between gap-2 text-sm">
                  <span className="inline-flex items-center gap-1.5 font-extrabold">
                    <QualityEggIcon quality={egg.quality} className="w-4 h-5" />
                    <span>{t.eggQuality[egg.quality]}</span>
                  </span>
                  <span className="font-bold tabular-nums text-[#5C4C44] dark:text-[#D5C8B8]">
                    {convertWeight(egg.weightG, settings.weightUnit).formatted}
                  </span>
                </figcaption>
                <div className="mt-1 text-xs font-semibold text-[#5C4C44] dark:text-[#D5C8B8] tabular-nums">
                  {formatLocalTime(egg.timestamp)} · {t.eggSizes[egg.size]}
                </div>
              </figure>
            );
          })}
        </div>
      </section>
    </div>
  );
};

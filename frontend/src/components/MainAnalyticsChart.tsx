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
import { Table, LineChart as LineChartIcon } from 'lucide-react';
import { farmApi } from '../api/client';
import { useI18n } from '../i18n';
import type { TimeRange, TimeseriesMetric, TimeseriesResponse } from '../types';
import { GlassCheckbox } from './GlassCheckbox';
import { Hint } from './Hint';
import { HourglassLoader } from './HourglassLoader';
import { EmptyPanel, ErrorPanel } from './StatePanels';

interface MainAnalyticsChartProps {
  range: TimeRange;
  onRangeChange: (r: TimeRange) => void;
  metric: TimeseriesMetric;
  onMetricChange: (m: TimeseriesMetric) => void;
  allowedMetrics?: TimeseriesMetric[];
  title?: string;
  refreshSignal?: number;
}

const ALL_METRICS: TimeseriesMetric[] = [
  'eggs',
  'total_weight',
  'avg_weight',
  'good_pct',
  'cracked_pct',
  'hen_day_pct',
  'temperature',
  'humidity',
  'light_hours',
];

const RANGES: TimeRange[] = ['day', 'week', 'month', 'year', 'custom'];

export const MainAnalyticsChart: React.FC<MainAnalyticsChartProps> = ({
  range,
  onRangeChange,
  metric,
  onMetricChange,
  allowedMetrics = ALL_METRICS,
  title,
  refreshSignal = 0,
}) => {
  const { t } = useI18n();
  const [compare, setCompare] = useState(false);
  const [showTable, setShowTable] = useState(false);
  const [customFrom, setCustomFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 14);
    return d.toISOString().slice(0, 10);
  });
  const [customTo, setCustomTo] = useState(() => new Date().toISOString().slice(0, 10));

  const [data, setData] = useState<TimeseriesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await farmApi.getTimeseries({
        metric,
        range,
        from: range === 'custom' ? customFrom : undefined,
        to: range === 'custom' ? customTo : undefined,
        compare,
      });
      setData(res);
      setSelectedIndex(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.errorSubtitle);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metric, range, compare, customFrom, customTo, refreshSignal]);

  const chartData = (data?.points ?? []).map((p, idx) => ({
    label: p.label,
    value: p.value,
    previous: compare ? data?.previousPoints[idx]?.value ?? null : null,
  }));

  const activePoint =
    selectedIndex !== null && chartData[selectedIndex]
      ? chartData[selectedIndex]
      : chartData[chartData.length - 1];

  const isRateOrEnv =
    metric === 'avg_weight' ||
    metric === 'good_pct' ||
    metric === 'cracked_pct' ||
    metric === 'hen_day_pct' ||
    metric === 'temperature' ||
    metric === 'humidity';

  return (
    <section
      aria-label={title || t.chart.title}
      className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 sm:p-6 shadow-sm"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-extrabold text-[#3B2F2A] dark:text-[#F5EFE6]">
            {title || t.chart.title}
          </h2>
        </div>

        {/* Range Switcher */}
        <div
          role="group"
          aria-label="Time range"
          className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-[#F4EFE2] dark:bg-[#302923]"
        >
          {RANGES.map((r) => {
            const active = range === r;
            return (
              <button
                key={r}
                type="button"
                onClick={() => onRangeChange(r)}
                aria-pressed={active}
                className={`min-h-[44px] px-3.5 py-2 rounded-lg text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#4F7F5B] text-white shadow-xs'
                    : 'text-[#3B2F2A] dark:text-[#F5EFE6] hover:bg-white/70 dark:hover:bg-[#26211D]'
                }`}
              >
                {t.chart.ranges[r]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom Date Inputs */}
      {range === 'custom' && (
        <div className="mt-4 flex flex-wrap items-end gap-3 p-3.5 rounded-xl bg-[#F4EFE2] dark:bg-[#302923]">
          <label className="flex flex-col gap-1 text-sm font-bold text-[#3B2F2A] dark:text-[#F5EFE6]">
            <span>{t.chart.from}</span>
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="min-h-[44px] px-3 rounded-lg bg-white dark:bg-[#26211D] border border-[#D8CCB8] dark:border-[#4A3F36] text-[#3B2F2A] dark:text-[#F5EFE6]"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-bold text-[#3B2F2A] dark:text-[#F5EFE6]">
            <span>{t.chart.to}</span>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="min-h-[44px] px-3 rounded-lg bg-white dark:bg-[#26211D] border border-[#D8CCB8] dark:border-[#4A3F36] text-[#3B2F2A] dark:text-[#F5EFE6]"
            />
          </label>
        </div>
      )}

      {/* Metric + Compare + Table Toggle Row */}
      <div className="mt-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm font-bold text-[#5C4C44] dark:text-[#D5C8B8]">
            <span>Show:</span>
            <select
              aria-label="Select chart metric"
              value={metric}
              onChange={(e) => onMetricChange(e.target.value as TimeseriesMetric)}
              className="min-h-[48px] px-3.5 py-2 rounded-xl bg-[#F4EFE2] dark:bg-[#302923] border border-[#D8CCB8] dark:border-[#4A3F36] text-[#3B2F2A] dark:text-[#F5EFE6] font-bold"
            >
              {allowedMetrics.map((m) => (
                <option key={m} value={m}>
                  {t.chart.metrics[m]}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-center gap-1">
            <GlassCheckbox
              checked={compare}
              onChange={setCompare}
              label={t.chart.comparePrevious}
            />
            <Hint text={t.hints.comparePrev} label="About comparing periods" />
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowTable((s) => !s)}
          className="min-h-[48px] px-4 py-2 rounded-xl border border-[#D8CCB8] dark:border-[#4A3F36] bg-[#FBF7EE] dark:bg-[#302923] text-[#3B2F2A] dark:text-[#F5EFE6] font-bold text-sm inline-flex items-center gap-2 hover:bg-[#F4EFE2] dark:hover:bg-[#3B322B] transition-colors self-start md:self-auto whitespace-nowrap shrink-0"
        >
          {showTable ? (
            <>
              <LineChartIcon className="w-4 h-4" aria-hidden="true" />
              <span>{t.chart.showAsChart}</span>
            </>
          ) : (
            <>
              <Table className="w-4 h-4" aria-hidden="true" />
              <span>{t.chart.showAsTable}</span>
            </>
          )}
        </button>
      </div>

      {/* Summary Strip */}
      {data && !loading && !error && (
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-[#F4EFE2] dark:bg-[#302923]">
            <div className="text-xs font-bold text-[#5C4C44] dark:text-[#D5C8B8]">
              {isRateOrEnv ? t.chart.average : t.chart.total}
            </div>
            <div className="text-xl font-extrabold tabular-nums text-[#3B2F2A] dark:text-[#F5EFE6] mt-0.5">
              {isRateOrEnv ? data.summary.average : data.summary.total} {data.unit}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#F4EFE2] dark:bg-[#302923]">
            <div className="text-xs font-bold text-[#5C4C44] dark:text-[#D5C8B8]">
              {t.chart.average}
            </div>
            <div className="text-xl font-extrabold tabular-nums text-[#3B2F2A] dark:text-[#F5EFE6] mt-0.5">
              {data.summary.average} {data.unit}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#F4EFE2] dark:bg-[#302923]">
            <div className="text-xs font-bold text-[#5C4C44] dark:text-[#D5C8B8]">
              {t.chart.bestPeriod}
            </div>
            <div className="text-xl font-extrabold text-[#3B6646] dark:text-[#86C495] mt-0.5 truncate">
              {data.summary.bestBucket}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#F4EFE2] dark:bg-[#302923]">
            <div className="text-xs font-bold text-[#5C4C44] dark:text-[#D5C8B8]">
              {t.chart.changeVsPrev}
            </div>
            <div
              className={`text-xl font-extrabold tabular-nums mt-0.5 ${
                data.summary.changePctVsPrevious >= 0
                  ? 'text-[#3B6646] dark:text-[#86C495]'
                  : 'text-[#B9442D] dark:text-[#E07058]'
              }`}
            >
              {data.summary.changePctVsPrevious >= 0 ? '+' : ''}
              {data.summary.changePctVsPrevious}%
            </div>
          </div>
        </div>
      )}

      {/* Chart or Table Body */}
      <div className="mt-5">
        {loading ? (
          <div className="py-6">
            <HourglassLoader size="sm" caption={t.common.loadingEggs} />
          </div>
        ) : error ? (
          <ErrorPanel title={t.common.errorTitle} message={error} retryLabel={t.common.retry} onRetry={loadData} />
        ) : !data || chartData.length === 0 ? (
          <EmptyPanel message={t.eggsPage.empty} />
        ) : showTable ? (
          <div className="overflow-x-auto rounded-xl border border-[#E6DDD0] dark:border-[#3E352D]">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#F4EFE2] dark:bg-[#302923] text-sm font-bold text-[#3B2F2A] dark:text-[#F5EFE6]">
                <tr>
                  <th className="py-3 px-4">Period</th>
                  <th className="py-3 px-4 text-right">{t.chart.metrics[metric]} ({data.unit})</th>
                  {compare && (
                    <th className="py-3 px-4 text-right">{t.chart.previousLabel} ({data.unit})</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6DDD0] dark:divide-[#3E352D] text-base">
                {chartData.map((row, idx) => (
                  <tr key={idx} className="hover:bg-[#FBF7EE] dark:hover:bg-[#302923]/60">
                    <td className="py-2.5 px-4 font-semibold">{row.label}</td>
                    <td className="py-2.5 px-4 text-right font-bold tabular-nums">{row.value}</td>
                    {compare && (
                      <td className="py-2.5 px-4 text-right tabular-nums text-[#5C4C44] dark:text-[#D5C8B8]">
                        {row.previous ?? '—'}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div>
            {/* Tap/Keyboard friendly live readout bar */}
            {activePoint && (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#FBF7EE] dark:bg-[#302923] border border-[#E6DDD0] dark:border-[#3E352D] text-sm">
                <span className="font-bold text-[#3B2F2A] dark:text-[#F5EFE6]">
                  {activePoint.label}:{' '}
                  <span className="text-[#3B6646] dark:text-[#86C495] tabular-nums">
                    {activePoint.value} {data.unit}
                  </span>
                  {compare && activePoint.previous !== null && (
                    <span className="ml-3 text-[#5C4C44] dark:text-[#D5C8B8] tabular-nums">
                      ({t.chart.previousLabel}: {activePoint.previous} {data.unit})
                    </span>
                  )}
                </span>
                <span className="text-xs text-[#5C4C44] dark:text-[#D5C8B8]">
                  Tap or hover chart points for details
                </span>
              </div>
            )}

            <div className="w-full h-72 sm:h-80">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={chartData}
                  margin={{ top: 10, right: 16, left: 0, bottom: 8 }}
                  onClick={(state) => {
                    if (state && typeof state.activeTooltipIndex === 'number') {
                      setSelectedIndex(state.activeTooltipIndex);
                    }
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6DDD0" />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#5C4C44', fontSize: 13, fontWeight: 700 }}
                    tickMargin={8}
                    stroke="#C7B9A5"
                  />
                  <YAxis
                    tick={{ fill: '#5C4C44', fontSize: 13, fontWeight: 700 }}
                    width={46}
                    stroke="#C7B9A5"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#26211D',
                      borderColor: '#3E352D',
                      borderRadius: '12px',
                      color: '#F5EFE6',
                      fontWeight: 700,
                    }}
                    itemStyle={{ color: '#F5EFE6' }}
                  />
                  {compare && (
                    <Line
                      type="monotone"
                      dataKey="previous"
                      name={t.chart.previousLabel}
                      stroke="#9D8D7F"
                      strokeWidth={2.5}
                      strokeDasharray="6 4"
                      dot={false}
                      isAnimationActive={false}
                    />
                  )}
                  <Line
                    type="monotone"
                    dataKey="value"
                    name={`${t.chart.metrics[metric]} (${data.unit})`}
                    stroke="#4F7F5B"
                    strokeWidth={3.5}
                    dot={{ r: 4, fill: '#4F7F5B', strokeWidth: 2, stroke: '#FFFDF8' }}
                    activeDot={{ r: 7, fill: '#F2B84B', stroke: '#3B2F2A', strokeWidth: 2 }}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

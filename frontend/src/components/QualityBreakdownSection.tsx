import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { farmApi } from '../api/client';
import { useI18n } from '../i18n';
import type { QualityBreakdownPoint, TimeRange } from '../types';
import { HourglassLoader } from './HourglassLoader';
import { EmptyPanel, ErrorPanel } from './StatePanels';

export const QualityBreakdownSection: React.FC<{
  range: TimeRange;
  refreshSignal?: number;
}> = ({ range, refreshSignal = 0 }) => {
  const { t } = useI18n();
  const [data, setData] = useState<QualityBreakdownPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await farmApi.getQualityBreakdown(range);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.errorSubtitle);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, refreshSignal]);

  return (
    <section className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 sm:p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h2 className="text-xl font-extrabold text-[#3B2F2A] dark:text-[#F5EFE6]">
          {t.qualityPage.stackedTitle}
        </h2>
        <span className="text-sm font-semibold text-[#5C4C44] dark:text-[#D5C8B8]">
          {t.chart.ranges[range]}
        </span>
      </div>

      {loading ? (
        <HourglassLoader size="sm" caption={t.common.loadingEggs} />
      ) : error ? (
        <ErrorPanel title={t.common.errorTitle} message={error} retryLabel={t.common.retry} onRetry={load} />
      ) : data.length === 0 ? (
        <EmptyPanel message={t.eggsPage.empty} />
      ) : (
        <div className="w-full h-64 sm:h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E6DDD0" />
              <XAxis
                dataKey="label"
                tick={{ fill: '#5C4C44', fontSize: 13, fontWeight: 700 }}
                stroke="#C7B9A5"
              />
              <YAxis
                tick={{ fill: '#5C4C44', fontSize: 13, fontWeight: 700 }}
                width={42}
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
              />
              <Legend wrapperStyle={{ fontSize: '14px', fontWeight: 700 }} />
              <Bar dataKey="good" stackId="q" name={t.eggQuality.good} fill="#4F7F5B" isAnimationActive={false} />
              <Bar dataKey="dirty" stackId="q" name={t.eggQuality.dirty} fill="#F2B84B" isAnimationActive={false} />
              <Bar dataKey="misshapen" stackId="q" name={t.eggQuality.misshapen} fill="#376A87" isAnimationActive={false} />
              <Bar dataKey="cracked" stackId="q" name={t.eggQuality.cracked} fill="#C8553D" isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
};

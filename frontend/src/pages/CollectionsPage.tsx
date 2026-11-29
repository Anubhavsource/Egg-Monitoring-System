import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckSquare, Play } from 'lucide-react';
import { farmApi } from '../api/client';
import { HourglassLoader } from '../components/HourglassLoader';
import { EmptyPanel, ErrorPanel } from '../components/StatePanels';
import { useFarmApp } from '../hooks/useFarmApp';
import { useI18n } from '../i18n';
import type { CollectionBatch, CollectionTimesSummary } from '../types';
import {
  convertTotalWeight,
  convertWeight,
  formatLocalDateTime,
} from '../utils/calculations';

export const CollectionsPage: React.FC = () => {
  const { settings, liveTick } = useFarmApp();
  const { t } = useI18n();

  const [batches, setBatches] = useState<CollectionBatch[]>([]);
  const [windows, setWindows] = useState<CollectionTimesSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setError(null);
    try {
      const [colList, winRes] = await Promise.all([
        farmApi.getCollections(),
        farmApi.getCollectionTimes('month'),
      ]);
      setBatches(colList);
      setWindows(winRes);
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

  const openBatch = batches.find((b) => b.status === 'open') ?? null;

  const handleStart = async () => {
    setBusyAction(true);
    try {
      await farmApi.startCollection();
      await load();
    } finally {
      setBusyAction(false);
    }
  };

  const handleClose = async (id: string) => {
    setBusyAction(true);
    try {
      await farmApi.closeCollection(id);
      await load();
    } finally {
      setBusyAction(false);
    }
  };

  if (loading && batches.length === 0) {
    return <HourglassLoader size="lg" caption={t.common.loadingEggs} />;
  }

  if (error && batches.length === 0) {
    return <ErrorPanel title={t.common.errorTitle} message={error} retryLabel={t.common.retry} onRetry={load} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold">{t.collectionsPage.title}</h1>
          <p className="text-base text-[#5C4C44] dark:text-[#D5C8B8] mt-1">
            {t.collectionsPage.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={busyAction}
            onClick={handleStart}
            className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#4F7F5B] hover:bg-[#3B6646] text-white font-bold inline-flex items-center gap-2 disabled:opacity-50"
          >
            <Play className="w-4 h-4" aria-hidden="true" />
            <span>{t.collectionsPage.startCollection}</span>
          </button>

          {openBatch && (
            <button
              type="button"
              disabled={busyAction}
              onClick={() => handleClose(openBatch.id)}
              className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#F2B84B] hover:bg-[#E0A73A] text-[#3B2F2A] font-extrabold inline-flex items-center gap-2 disabled:opacity-50"
            >
              <CheckSquare className="w-4 h-4" aria-hidden="true" />
              <span>{t.collectionsPage.closeCollection}</span>
            </button>
          )}
        </div>
      </div>

      {/* Active Collection Banner */}
      <section className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-sm font-bold text-[#3B6646] dark:text-[#86C495]">
            {openBatch ? t.collectionsPage.activeBatch : t.collectionsPage.noActiveBatch}
          </div>
          {openBatch && (
            <div className="mt-1 text-xl font-extrabold">
              {openBatch.label} —{' '}
              <span className="tabular-nums">{openBatch.eggCount} eggs</span>
            </div>
          )}
        </div>

        {windows && (
          <div className="flex flex-wrap gap-4 text-sm">
            <div className="px-3.5 py-2 rounded-xl bg-[#F4EFE2] dark:bg-[#302923]">
              <div className="font-bold text-[#5C4C44] dark:text-[#D5C8B8]">
                {t.collectionsPage.typicalFirst}
              </div>
              <div className="font-extrabold text-base tabular-nums">
                {windows.typicalFirstEggTime}
              </div>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-[#F4EFE2] dark:bg-[#302923]">
              <div className="font-bold text-[#5C4C44] dark:text-[#D5C8B8]">
                {t.collectionsPage.typicalLast}
              </div>
              <div className="font-extrabold text-base tabular-nums">
                {windows.typicalLastEggTime}
              </div>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-[#E5F2E8] dark:bg-[#243B2A]">
              <div className="font-bold text-[#2F5739] dark:text-[#98D4A6]">
                {t.collectionsPage.bestWindow}
              </div>
              <div className="font-extrabold text-base tabular-nums">
                {windows.peakWindow}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Best Collection Windows Chart */}
      {windows && (
        <section className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 sm:p-6 shadow-sm">
          <h2 className="text-xl font-extrabold mb-4">{t.collectionsPage.windowsChartTitle}</h2>
          <div className="w-full h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={windows.windows} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6DDD0" />
                <XAxis dataKey="hourLabel" tick={{ fill: '#5C4C44', fontSize: 13, fontWeight: 700 }} />
                <YAxis tick={{ fill: '#5C4C44', fontSize: 13, fontWeight: 700 }} width={36} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#26211D',
                    borderColor: '#3E352D',
                    borderRadius: '12px',
                    color: '#F5EFE6',
                    fontWeight: 700,
                  }}
                />
                <Bar dataKey="eggCount" name="Eggs" radius={[8, 8, 0, 0]} isAnimationActive={false}>
                  {windows.windows.map((entry, idx) => (
                    <Cell key={idx} fill={entry.recommended ? '#4F7F5B' : '#D5C8B8'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {/* Batches Table */}
      <section className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] shadow-sm overflow-hidden">
        {batches.length === 0 ? (
          <EmptyPanel message={t.collectionsPage.empty} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#F4EFE2] dark:bg-[#302923] text-sm font-bold">
                <tr>
                  <th className="py-3.5 px-4">{t.collectionsPage.colBatch}</th>
                  <th className="py-3.5 px-4">{t.collectionsPage.colStart}</th>
                  <th className="py-3.5 px-4">{t.collectionsPage.colEnd}</th>
                  <th className="py-3.5 px-4 text-right">{t.collectionsPage.colCount}</th>
                  <th className="py-3.5 px-4 text-right">{t.collectionsPage.colTotalWeight}</th>
                  <th className="py-3.5 px-4 text-right">{t.collectionsPage.colAvgWeight}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6DDD0] dark:divide-[#3E352D] text-base">
                {batches.map((b) => (
                  <tr key={b.id} className="hover:bg-[#FBF7EE] dark:hover:bg-[#302923]/60">
                    <td className="py-3.5 px-4 font-extrabold">{b.label}</td>
                    <td className="py-3.5 px-4 tabular-nums">{formatLocalDateTime(b.startedAt)}</td>
                    <td className="py-3.5 px-4 tabular-nums">
                      {b.closedAt ? (
                        formatLocalDateTime(b.closedAt)
                      ) : (
                        <span className="font-bold text-[#3B6646] dark:text-[#86C495]">
                          {t.collectionsPage.stillOpen}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-extrabold tabular-nums">
                      {b.eggCount}
                    </td>
                    <td className="py-3.5 px-4 text-right font-bold tabular-nums">
                      {convertTotalWeight(b.totalWeightG, settings.weightUnit).formatted}
                    </td>
                    <td className="py-3.5 px-4 text-right font-bold tabular-nums">
                      {convertWeight(b.avgWeightG, settings.weightUnit).formatted}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

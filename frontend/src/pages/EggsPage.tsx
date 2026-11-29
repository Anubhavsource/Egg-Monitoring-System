import React, { useEffect, useState } from 'react';
import { Ban, Download, X } from 'lucide-react';
import { farmApi } from '../api/client';
import { QualityEggIcon } from '../components/FarmIllustrations';
import { GlassCheckbox } from '../components/GlassCheckbox';
import { Hint } from '../components/Hint';
import { HourglassLoader } from '../components/HourglassLoader';
import { EmptyPanel, ErrorPanel } from '../components/StatePanels';
import { useFarmApp } from '../hooks/useFarmApp';
import { useI18n } from '../i18n';
import type { EggQuality, EggRecord, EggSize, PaginationMeta } from '../types';
import {
  convertWeight,
  formatLocalDateTime,
  formatLocalTime,
  rowsToCsv,
} from '../utils/calculations';

export const EggsPage: React.FC = () => {
  const { settings, liveTick } = useFarmApp();
  const { t, format } = useI18n();

  const [sizeFilter, setSizeFilter] = useState<EggSize | 'all'>('all');
  const [qualityFilter, setQualityFilter] = useState<EggQuality | 'all'>('all');
  const [onlyCracked, setOnlyCracked] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<'timestamp' | 'weightG' | 'qualityScore'>('timestamp');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [offset, setOffset] = useState(0);
  const limit = 15;

  const [eggs, setEggs] = useState<EggRecord[]>([]);
  const [page, setPage] = useState<PaginationMeta>({ limit, offset: 0, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedEgg, setSelectedEgg] = useState<EggRecord | null>(null);
  const [markingInvalid, setMarkingInvalid] = useState(false);

  const loadEggs = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await farmApi.getEggs({
        from: dateFrom || undefined,
        to: dateTo || undefined,
        size: sizeFilter,
        quality: onlyCracked ? 'cracked' : qualityFilter,
        onlyCracked,
        sort: sortBy,
        order: sortOrder,
        limit,
        offset,
      });
      setEggs(res.items);
      setPage(res.page);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.errorSubtitle);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEggs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sizeFilter, qualityFilter, onlyCracked, dateFrom, dateTo, sortBy, sortOrder, offset, liveTick]);

  const handleExport = async () => {
    const res = await farmApi.getEggs({
      from: dateFrom || undefined,
      to: dateTo || undefined,
      size: sizeFilter,
      quality: onlyCracked ? 'cracked' : qualityFilter,
      onlyCracked,
      sort: sortBy,
      order: sortOrder,
      limit: 500,
      offset: 0,
    });
    const csv = rowsToCsv(
      ['Time', `Weight (${settings.weightUnit})`, 'Size', 'Quality', 'Score', 'Batch', 'Valid'],
      res.items.map((e) => [
        formatLocalDateTime(e.timestamp),
        convertWeight(e.weightG, settings.weightUnit).value,
        t.eggSizes[e.size],
        t.eggQuality[e.quality],
        e.qualityScore,
        e.collectionBatchLabel,
        e.isValid ? 'Yes' : 'Invalid',
      ])
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'eggs-log.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleMarkInvalid = async (egg: EggRecord) => {
    setMarkingInvalid(true);
    try {
      const updated = await farmApi.markEggInvalid(egg.id);
      setSelectedEgg(updated);
      setEggs((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
    } finally {
      setMarkingInvalid(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold">{t.eggsPage.title}</h1>
          <p className="text-base text-[#5C4C44] dark:text-[#D5C8B8] mt-1">
            {t.eggsPage.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={handleExport}
          className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#4F7F5B] hover:bg-[#3B6646] text-white font-bold inline-flex items-center gap-2 self-start sm:self-auto whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          <span>{t.common.exportCsv}</span>
        </button>
      </div>

      {/* Filters */}
      <section
        aria-label="Egg log filters"
        className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-4 sm:p-5 shadow-sm space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <label className="flex flex-col gap-1 text-sm font-bold">
            <span>{t.eggsPage.dateFrom}</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setOffset(0);
              }}
              className="min-h-[48px] px-3 rounded-xl bg-[#FBF7EE] dark:bg-[#302923] border border-[#D8CCB8] dark:border-[#4A3F36]"
            />
          </label>

          <label className="flex flex-col gap-1 text-sm font-bold">
            <span>{t.eggsPage.dateTo}</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setOffset(0);
              }}
              className="min-h-[48px] px-3 rounded-xl bg-[#FBF7EE] dark:bg-[#302923] border border-[#D8CCB8] dark:border-[#4A3F36]"
            />
          </label>

          <label className="flex flex-col gap-1 text-sm font-bold">
            <span>{t.eggsPage.filterSize}</span>
            <select
              value={sizeFilter}
              onChange={(e) => {
                setSizeFilter(e.target.value as EggSize | 'all');
                setOffset(0);
              }}
              className="min-h-[48px] px-3 rounded-xl bg-[#FBF7EE] dark:bg-[#302923] border border-[#D8CCB8] dark:border-[#4A3F36]"
            >
              <option value="all">{t.common.all}</option>
              <option value="small">{t.eggSizes.small}</option>
              <option value="medium">{t.eggSizes.medium}</option>
              <option value="large">{t.eggSizes.large}</option>
              <option value="xl">{t.eggSizes.xl}</option>
            </select>
          </label>

          <label className="flex flex-col gap-1 text-sm font-bold">
            <span>{t.eggsPage.filterQuality}</span>
            <select
              value={onlyCracked ? 'cracked' : qualityFilter}
              disabled={onlyCracked}
              onChange={(e) => {
                setQualityFilter(e.target.value as EggQuality | 'all');
                setOffset(0);
              }}
              className="min-h-[48px] px-3 rounded-xl bg-[#FBF7EE] dark:bg-[#302923] border border-[#D8CCB8] dark:border-[#4A3F36] disabled:opacity-50"
            >
              <option value="all">{t.common.all}</option>
              <option value="good">{t.eggQuality.good}</option>
              <option value="dirty">{t.eggQuality.dirty}</option>
              <option value="cracked">{t.eggQuality.cracked}</option>
              <option value="misshapen">{t.eggQuality.misshapen}</option>
            </select>
          </label>

          <label className="flex flex-col gap-1 text-sm font-bold">
            <span>{t.eggsPage.sortBy}</span>
            <select
              value={`${sortBy}:${sortOrder}`}
              onChange={(e) => {
                const [s, o] = e.target.value.split(':') as ['timestamp' | 'weightG' | 'qualityScore', 'asc' | 'desc'];
                setSortBy(s);
                setSortOrder(o);
                setOffset(0);
              }}
              className="min-h-[48px] px-3 rounded-xl bg-[#FBF7EE] dark:bg-[#302923] border border-[#D8CCB8] dark:border-[#4A3F36]"
            >
              <option value="timestamp:desc">Newest first</option>
              <option value="timestamp:asc">Oldest first</option>
              <option value="weightG:desc">Heaviest first</option>
              <option value="weightG:asc">Lightest first</option>
              <option value="qualityScore:asc">Lowest score first</option>
            </select>
          </label>
        </div>

        <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
          <GlassCheckbox
            checked={onlyCracked}
            onChange={(checked) => {
              setOnlyCracked(checked);
              setOffset(0);
            }}
            label={t.eggsPage.onlyCracked}
          />
          <span className="text-sm font-bold text-[#5C4C44] dark:text-[#D5C8B8] tabular-nums">
            {format(t.eggsPage.showingCount, { shown: eggs.length, total: page.total })}
          </span>
        </div>
      </section>

      {/* Table */}
      {loading && eggs.length === 0 ? (
        <HourglassLoader size="sm" caption={t.common.loadingEggs} />
      ) : error ? (
        <ErrorPanel title={t.common.errorTitle} message={error} retryLabel={t.common.retry} onRetry={loadEggs} />
      ) : eggs.length === 0 ? (
        <EmptyPanel message={t.eggsPage.empty} />
      ) : (
        <div className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#F4EFE2] dark:bg-[#302923] text-sm font-bold">
                <tr>
                  <th className="py-3.5 px-4">{t.eggsPage.colTime}</th>
                  <th className="py-3.5 px-4 text-right">{t.eggsPage.colWeight}</th>
                  <th className="py-3.5 px-4">{t.eggsPage.colSize}</th>
                  <th className="py-3.5 px-4">{t.eggsPage.colQuality}</th>
                  <th className="py-3.5 px-4">{t.eggsPage.colPhoto}</th>
                  <th className="py-3.5 px-4 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6DDD0] dark:divide-[#3E352D] text-base">
                {eggs.map((egg) => (
                  <tr
                    key={egg.id}
                    className={`hover:bg-[#FBF7EE] dark:hover:bg-[#302923]/60 ${
                      !egg.isValid ? 'opacity-55' : ''
                    }`}
                  >
                    <td className="py-3 px-4 font-semibold tabular-nums whitespace-nowrap">
                      {formatLocalTime(egg.timestamp)}
                    </td>
                    <td className="py-3 px-4 text-right font-extrabold tabular-nums whitespace-nowrap">
                      {convertWeight(egg.weightG, settings.weightUnit).formatted}
                    </td>
                    <td className="py-3 px-4 font-bold">{t.eggSizes[egg.size]}</td>
                    <td className="py-3 px-4">
                      <span className="inline-flex items-center gap-2 font-bold">
                        <QualityEggIcon quality={egg.quality} className="w-5 h-6 shrink-0" />
                        <span>{t.eggQuality[egg.quality]}</span>
                      </span>
                    </td>
                    <td className="py-2 px-4">
                      <img
                        src={egg.imageUrl}
                        alt={`${t.eggQuality[egg.quality]} ${t.eggSizes[egg.size]} egg`}
                        referrerPolicy="no-referrer"
                        className="w-12 h-11 rounded-lg object-cover border border-[#E6DDD0] dark:border-[#3E352D]"
                      />
                    </td>
                    <td className="py-2 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedEgg(egg)}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#F4EFE2] dark:bg-[#302923] hover:bg-[#E6DDD0] dark:hover:bg-[#3E352D] text-sm font-extrabold"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="p-4 border-t border-[#E6DDD0] dark:border-[#3E352D] flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={offset === 0}
              onClick={() => setOffset((o) => Math.max(0, o - limit))}
              className="min-h-[48px] px-5 rounded-xl border border-[#D8CCB8] dark:border-[#4A3F36] font-bold disabled:opacity-40"
            >
              {t.eggsPage.prevPage}
            </button>
            <button
              type="button"
              disabled={offset + limit >= page.total}
              onClick={() => setOffset((o) => o + limit)}
              className="min-h-[48px] px-5 rounded-xl border border-[#D8CCB8] dark:border-[#4A3F36] font-bold disabled:opacity-40"
            >
              {t.eggsPage.nextPage}
            </button>
          </div>
        </div>
      )}

      {/* Egg Detail Panel Modal */}
      {selectedEgg && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="egg-detail-title"
        >
          <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-[#26211D] border border-[#E6DDD0] dark:border-[#3E352D] p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-3">
              <h2 id="egg-detail-title" className="text-xl font-extrabold">
                {t.eggsPage.detailTitle}
              </h2>
              <button
                type="button"
                onClick={() => setSelectedEgg(null)}
                aria-label={t.common.close}
                className="min-w-[48px] min-h-[48px] inline-flex items-center justify-center rounded-xl hover:bg-[#F4EFE2] dark:hover:bg-[#302923]"
              >
                <X className="w-6 h-6" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 flex flex-col sm:flex-row gap-5 items-center sm:items-start">
              <img
                src={selectedEgg.imageUrl}
                alt={`${t.eggQuality[selectedEgg.quality]} egg`}
                referrerPolicy="no-referrer"
                className="w-40 h-36 rounded-2xl object-cover border border-[#E6DDD0] dark:border-[#3E352D] shrink-0"
              />
              <dl className="flex-1 w-full space-y-2.5 text-base">
                <div className="flex justify-between gap-4 border-b border-[#E6DDD0] dark:border-[#3E352D] pb-1.5">
                  <dt className="text-[#5C4C44] dark:text-[#D5C8B8] font-bold">{t.eggsPage.colTime}</dt>
                  <dd className="font-extrabold tabular-nums whitespace-nowrap">{formatLocalDateTime(selectedEgg.timestamp)}</dd>
                </div>
                <div className="flex justify-between gap-4 border-b border-[#E6DDD0] dark:border-[#3E352D] pb-1.5">
                  <dt className="text-[#5C4C44] dark:text-[#D5C8B8] font-bold">{t.eggsPage.colWeight}</dt>
                  <dd className="font-extrabold tabular-nums whitespace-nowrap">
                    {convertWeight(selectedEgg.weightG, settings.weightUnit).formatted}
                  </dd>
                </div>
                <div className="flex justify-between gap-4 border-b border-[#E6DDD0] dark:border-[#3E352D] pb-1.5">
                  <dt className="text-[#5C4C44] dark:text-[#D5C8B8] font-bold">{t.eggsPage.colSize}</dt>
                  <dd className="font-extrabold whitespace-nowrap">{t.eggSizes[selectedEgg.size]}</dd>
                </div>
                <div className="flex justify-between gap-4 border-b border-[#E6DDD0] dark:border-[#3E352D] pb-1.5">
                  <dt className="text-[#5C4C44] dark:text-[#D5C8B8] font-bold">{t.eggsPage.colQuality}</dt>
                  <dd className="font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap">
                    <QualityEggIcon quality={selectedEgg.quality} className="w-5 h-6" />
                    <span>{t.eggQuality[selectedEgg.quality]}</span>
                  </dd>
                </div>
                <div className="flex justify-between items-center gap-4 border-b border-[#E6DDD0] dark:border-[#3E352D] pb-1.5">
                  <dt className="text-[#5C4C44] dark:text-[#D5C8B8] font-bold inline-flex items-center gap-1">
                    <span>{t.eggsPage.qualityScore}</span>
                    <Hint text={t.hints.qualityScore} label="About quality score" />
                  </dt>
                  <dd className="font-extrabold tabular-nums whitespace-nowrap">{selectedEgg.qualityScore} / 100</dd>
                </div>
                <div className="flex justify-between gap-4 border-b border-[#E6DDD0] dark:border-[#3E352D] pb-1.5">
                  <dt className="text-[#5C4C44] dark:text-[#D5C8B8] font-bold">{t.eggsPage.dimensions}</dt>
                  <dd className="font-extrabold tabular-nums whitespace-nowrap">
                    {selectedEgg.lengthMm} × {selectedEgg.widthMm} mm
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#5C4C44] dark:text-[#D5C8B8] font-bold">{t.eggsPage.batch}</dt>
                  <dd className="font-extrabold whitespace-nowrap">{selectedEgg.collectionBatchLabel}</dd>
                </div>
              </dl>
            </div>

            {!selectedEgg.isValid ? (
              <div className="mt-5 p-3.5 rounded-xl bg-[#FDF3DC] dark:bg-[#3A2E1A] text-sm font-bold">
                {t.eggsPage.alreadyInvalid}
              </div>
            ) : (
              <div className="mt-6 flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  disabled={markingInvalid}
                  onClick={() => handleMarkInvalid(selectedEgg)}
                  className="min-h-[48px] px-5 rounded-xl bg-[#B9442D] hover:bg-[#9C3622] text-white font-bold inline-flex items-center gap-2 disabled:opacity-50"
                >
                  <Ban className="w-4 h-4" aria-hidden="true" />
                  <span>{t.eggsPage.markInvalid}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

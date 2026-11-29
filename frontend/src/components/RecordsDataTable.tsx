import React, { useEffect, useState } from 'react';
import { ArrowDownUp, Download } from 'lucide-react';
import { farmApi } from '../api/client';
import { useI18n } from '../i18n';
import type { DataTableResponse, DataTableSource, TimeRange } from '../types';
import { HourglassLoader } from './HourglassLoader';
import { EmptyPanel, ErrorPanel } from './StatePanels';

const SOURCES: DataTableSource[] = ['eggs', 'environment', 'tray', 'collections', 'alerts'];

export const RecordsDataTable: React.FC<{
  range: TimeRange;
  refreshSignal?: number;
}> = ({ range, refreshSignal = 0 }) => {
  const { t } = useI18n();
  const [source, setSource] = useState<DataTableSource>('eggs');
  const [sortCol, setSortCol] = useState<string>('');
  const [order, setOrder] = useState<'asc' | 'desc'>('desc');
  const [offset, setOffset] = useState(0);
  const limit = 8;

  const [table, setTable] = useState<DataTableResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await farmApi.getDataTable({
        source,
        range,
        sort: sortCol || undefined,
        order,
        limit,
        offset,
      });
      setTable(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.errorSubtitle);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, range, sortCol, order, offset, refreshSignal]);

  const handleSort = (key: string) => {
    if (sortCol === key) {
      setOrder((o) => (o === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(key);
      setOrder('desc');
    }
    setOffset(0);
  };

  const handleExport = async () => {
    try {
      const csv = await farmApi.exportCsv(source);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${source}-records.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // ignore if cancelled
    }
  };

  return (
    <section className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 sm:p-6 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <h2 className="text-xl font-extrabold text-[#3B2F2A] dark:text-[#F5EFE6]">
          {t.home.recordsHeading}
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-[#F4EFE2] dark:bg-[#302923]">
            {SOURCES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setSource(s);
                  setSortCol('');
                  setOffset(0);
                }}
                aria-pressed={source === s}
                className={`min-h-[44px] px-3 py-1.5 rounded-lg text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${
                  source === s
                    ? 'bg-[#4F7F5B] text-white'
                    : 'text-[#3B2F2A] dark:text-[#F5EFE6] hover:bg-white/70 dark:hover:bg-[#26211D]'
                }`}
              >
                {t.home.sourceLabels[s]}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExport}
            className="min-h-[48px] px-4 py-2 rounded-xl border border-[#4F7F5B] text-[#3B6646] dark:text-[#86C495] font-bold text-sm inline-flex items-center gap-2 hover:bg-[#4F7F5B]/10 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>{t.common.exportCsv}</span>
          </button>
        </div>
      </div>

      {loading ? (
        <HourglassLoader size="sm" caption={t.common.loadingEggs} />
      ) : error ? (
        <ErrorPanel title={t.common.errorTitle} message={error} retryLabel={t.common.retry} onRetry={load} />
      ) : !table || table.rows.length === 0 ? (
        <EmptyPanel message={t.common.emptyDefault} />
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-[#E6DDD0] dark:border-[#3E352D]">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#F4EFE2] dark:bg-[#302923] text-sm font-bold text-[#3B2F2A] dark:text-[#F5EFE6]">
                <tr>
                  {table.columns.map((col) => (
                    <th key={col.key} className={`py-3 px-4 ${col.numeric ? 'text-right' : 'text-left'}`}>
                      <button
                        type="button"
                        onClick={() => handleSort(col.key)}
                        className="inline-flex items-center gap-1.5 min-h-[36px] font-bold hover:text-[#3B6646] dark:hover:text-[#F2B84B]"
                      >
                        <span>{col.label}</span>
                        <ArrowDownUp className="w-3.5 h-3.5 opacity-70" aria-hidden="true" />
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6DDD0] dark:divide-[#3E352D] text-base">
                {table.rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-[#FBF7EE] dark:hover:bg-[#302923]/60">
                    {table.columns.map((col) => (
                      <td
                        key={col.key}
                        className={`py-3 px-4 ${col.numeric ? 'text-right tabular-nums font-bold' : 'font-semibold'}`}
                      >
                        {String(row[col.key] ?? '—')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm font-semibold text-[#5C4C44] dark:text-[#D5C8B8]">
            <span>
              Showing {Math.min(table.page.total, table.page.offset + 1)}–
              {Math.min(table.page.total, table.page.offset + table.rows.length)} of {table.page.total}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={offset === 0}
                onClick={() => setOffset((o) => Math.max(0, o - limit))}
                className="min-h-[44px] px-4 rounded-xl border border-[#D8CCB8] dark:border-[#4A3F36] disabled:opacity-40 font-bold text-[#3B2F2A] dark:text-[#F5EFE6]"
              >
                {t.eggsPage.prevPage}
              </button>
              <button
                type="button"
                disabled={offset + limit >= table.page.total}
                onClick={() => setOffset((o) => o + limit)}
                className="min-h-[44px] px-4 rounded-xl border border-[#D8CCB8] dark:border-[#4A3F36] disabled:opacity-40 font-bold text-[#3B2F2A] dark:text-[#F5EFE6]"
              >
                {t.eggsPage.nextPage}
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
};

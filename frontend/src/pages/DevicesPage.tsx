import React, { useEffect, useState } from 'react';
import { Camera, CheckCircle2, Cpu, Scale, Wifi, WifiOff } from 'lucide-react';
import { farmApi } from '../api/client';
import { HourglassLoader } from '../components/HourglassLoader';
import { EmptyPanel, ErrorPanel } from '../components/StatePanels';
import { useFarmApp } from '../hooks/useFarmApp';
import { useI18n } from '../i18n';
import type { DeviceNode } from '../types';
import { formatLocalDateTime } from '../utils/calculations';

export const DevicesPage: React.FC = () => {
  const { liveTick } = useFarmApp();
  const { t } = useI18n();

  const [devices, setDevices] = useState<DeviceNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmTareDevice, setConfirmTareDevice] = useState<DeviceNode | null>(null);
  const [taring, setTaring] = useState(false);
  const [tareBanner, setTareBanner] = useState<string | null>(null);

  const load = async () => {
    setError(null);
    try {
      const list = await farmApi.getDevices();
      setDevices(list);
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

  const handleConfirmTare = async () => {
    if (!confirmTareDevice) return;
    setTaring(true);
    setTareBanner(null);
    try {
      await farmApi.tareDevice(confirmTareDevice.id);
      setTareBanner(t.devicesPage.tareSuccess);
      setConfirmTareDevice(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.errorSubtitle);
    } finally {
      setTaring(false);
    }
  };

  const deviceIcon = (kind: DeviceNode['kind']) => {
    if (kind === 'scale_sensor') return Scale;
    if (kind === 'camera_node') return Camera;
    return Cpu;
  };

  if (loading && devices.length === 0) {
    return <HourglassLoader size="lg" caption={t.common.loadingEggs} />;
  }

  if (error && devices.length === 0) {
    return <ErrorPanel title={t.common.errorTitle} message={error} retryLabel={t.common.retry} onRetry={load} />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold">{t.devicesPage.title}</h1>
        <p className="text-base text-[#5C4C44] dark:text-[#D5C8B8] mt-1">
          {t.devicesPage.subtitle}
        </p>
      </div>

      {tareBanner && (
        <div
          role="status"
          className="p-4 rounded-2xl bg-[#E5F2E8] dark:bg-[#243B2A] border border-[#4F7F5B] text-[#2F5739] dark:text-[#98D4A6] font-bold flex items-center gap-2"
        >
          <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>{tareBanner}</span>
        </div>
      )}

      {devices.length === 0 ? (
        <EmptyPanel message={t.common.emptyDefault} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {devices.map((dev) => {
            const Icon = deviceIcon(dev.kind);
            return (
              <article
                key={dev.id}
                className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-5 shadow-sm flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="w-11 h-11 rounded-xl bg-[#F4EFE2] dark:bg-[#302923] flex items-center justify-center">
                        <Icon className="w-6 h-6 text-[#4F7F5B]" aria-hidden="true" />
                      </span>
                      <h2 className="text-lg font-extrabold">{dev.name}</h2>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-extrabold ${
                        dev.online
                          ? 'bg-[#E5F2E8] dark:bg-[#243B2A] text-[#2F5739] dark:text-[#98D4A6]'
                          : 'bg-[#FCEAE6] dark:bg-[#43231D] text-[#9E3520] dark:text-[#F19986]'
                      }`}
                    >
                      {dev.online ? (
                        <Wifi className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{dev.online ? t.devicesPage.online : t.devicesPage.offline}</span>
                    </span>
                  </div>

                  <dl className="mt-4 space-y-2 text-sm">
                    <div className="flex justify-between">
                      <dt className="font-bold text-[#5C4C44] dark:text-[#D5C8B8]">
                        {t.devicesPage.lastSeen}
                      </dt>
                      <dd className="font-bold tabular-nums">{formatLocalDateTime(dev.lastSeenAt)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="font-bold text-[#5C4C44] dark:text-[#D5C8B8]">
                        {t.devicesPage.wifiStrength}
                      </dt>
                      <dd className="font-bold">{dev.wifiStrengthLabel}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="font-bold text-[#5C4C44] dark:text-[#D5C8B8]">
                        {t.devicesPage.firmware}
                      </dt>
                      <dd className="font-bold tabular-nums">{dev.firmwareVersion}</dd>
                    </div>
                  </dl>
                </div>

                {dev.canTare && (
                  <button
                    type="button"
                    onClick={() => setConfirmTareDevice(dev)}
                    className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#4F7F5B] hover:bg-[#3B6646] text-white font-bold transition-colors"
                  >
                    {t.devicesPage.tareScale}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Tare Confirmation Dialog */}
      {confirmTareDevice && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tare-confirm-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#26211D] border border-[#E6DDD0] dark:border-[#3E352D] p-6 shadow-2xl">
            <h2 id="tare-confirm-title" className="text-xl font-extrabold">
              {t.devicesPage.tareConfirmTitle}
            </h2>
            <p className="mt-2 text-base text-[#5C4C44] dark:text-[#D5C8B8]">
              {t.devicesPage.tareConfirmBody}
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                disabled={taring}
                onClick={() => setConfirmTareDevice(null)}
                className="min-h-[48px] px-5 rounded-xl border border-[#D8CCB8] dark:border-[#4A3F36] font-bold"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                disabled={taring}
                onClick={handleConfirmTare}
                className="min-h-[48px] px-5 rounded-xl bg-[#4F7F5B] hover:bg-[#3B6646] text-white font-bold disabled:opacity-50"
              >
                {t.common.confirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

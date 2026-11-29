import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useI18n } from '../i18n';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'full' }> = ({
  variant = 'compact',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIosGuide, setShowIosGuide] = useState(false);
  const { t } = useI18n();

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-xl bg-[#4F7F5B] hover:bg-[#3B6646] text-white font-bold transition-colors whitespace-nowrap shrink-0 ${
          variant === 'full' ? 'min-h-[48px] px-5 py-2.5 w-full sm:w-auto' : 'min-h-[44px] px-3.5 py-2 text-sm'
        }`}
      >
        <Download className="w-4 h-4" aria-hidden="true" />
        <span>{t.pwa.installApp}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIosGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[#4F7F5B] text-[#3B6646] dark:text-[#86C495] font-bold hover:bg-[#4F7F5B]/10 transition-colors whitespace-nowrap shrink-0 ${
            variant === 'full' ? 'min-h-[48px] px-5 py-2.5 w-full sm:w-auto' : 'min-h-[44px] px-3.5 py-2 text-sm'
          }`}
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          <span>{t.pwa.installIos}</span>
        </button>

        {showIosGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#26211D] border border-[#E6DDD0] dark:border-[#3E352D] p-6 shadow-xl">
              <div className="flex items-start justify-between gap-3">
                <h3 id="ios-install-title" className="text-lg font-bold text-[#3B2F2A] dark:text-[#F5EFE6]">
                  {t.pwa.iosTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIosGuide(false)}
                  aria-label={t.common.close}
                  className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl hover:bg-[#F4EFE2] dark:hover:bg-[#302923]"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
              <div className="mt-3 space-y-2 text-base text-[#5C4C44] dark:text-[#D5C8B8]">
                <p>{t.pwa.iosStep1}</p>
                <p>{t.pwa.iosStep2}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                className="mt-5 w-full min-h-[48px] rounded-xl bg-[#4F7F5B] text-white font-bold"
              >
                {t.common.close}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

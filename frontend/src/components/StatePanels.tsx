import React from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';
import { HourglassLoader } from './HourglassLoader';
import { EmptyHenIllustration } from './FarmIllustrations';

export const LoadingPanel: React.FC<{ caption?: string }> = ({
  caption = "Gathering today's eggs...",
}) => (
  <div className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-8 flex items-center justify-center shadow-sm">
    <HourglassLoader size="sm" caption={caption} />
  </div>
);

export const EmptyPanel: React.FC<{
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ message, actionLabel, onAction }) => (
  <div className="bg-white dark:bg-[#26211D] rounded-2xl border border-[#E6DDD0] dark:border-[#3E352D] p-8 flex flex-col items-center text-center gap-3 shadow-sm">
    <EmptyHenIllustration className="w-24 h-24" />
    <p className="text-lg font-semibold text-[#3B2F2A] dark:text-[#F5EFE6] max-w-md">
      {message}
    </p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-2 min-h-[48px] px-5 py-2.5 rounded-xl bg-[#4F7F5B] hover:bg-[#3B6646] text-white font-bold transition-colors"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const ErrorPanel: React.FC<{
  title?: string;
  message: string;
  retryLabel?: string;
  onRetry: () => void;
}> = ({
  title = 'Could not load farm data',
  message,
  retryLabel = 'Try again',
  onRetry,
}) => (
  <div
    role="alert"
    className="bg-[#FDF2EF] dark:bg-[#35201C] rounded-2xl border border-[#E8B8AE] dark:border-[#7A3B2E] p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
  >
    <div className="flex items-start gap-3">
      <AlertTriangle className="w-6 h-6 text-[#B9442D] dark:text-[#E07058] shrink-0 mt-0.5" aria-hidden="true" />
      <div>
        <h3 className="font-bold text-lg text-[#3B2F2A] dark:text-[#F5EFE6]">{title}</h3>
        <p className="text-sm text-[#5C4C44] dark:text-[#D5C8B8] mt-0.5">{message}</p>
      </div>
    </div>
    <button
      type="button"
      onClick={onRetry}
      className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#B9442D] hover:bg-[#9C3622] text-white font-bold inline-flex items-center gap-2 shrink-0 transition-colors"
    >
      <RefreshCw className="w-4 h-4" aria-hidden="true" />
      <span>{retryLabel}</span>
    </button>
  </div>
);

import React from 'react';
import type { CoopComfortState, EggQuality, EggSize } from '../types';

export const HenEggLogo: React.FC<{ className?: string }> = ({ className = 'w-10 h-10' }) => (
  <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
    <circle cx="32" cy="32" r="30" fill="#4F7F5B" fillOpacity="0.14" />
    {/* Hen comb */}
    <path
      d="M27 14C27 10.5 30.5 8.5 33 11C34.5 8.5 38.5 9.5 38.5 13C40.5 12 42.5 14 41.5 16.5"
      fill="#C8553D"
      stroke="#3B2F2A"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Egg / hen body */}
    <path
      d="M32 16C22 16 15 29 15 41C15 50 22 56 32 56C42 56 49 50 49 41C49 29 42 16 32 16Z"
      fill="#FFFDF8"
      stroke="#3B2F2A"
      strokeWidth="2.5"
    />
    {/* Warm yolk / belly badge */}
    <ellipse cx="32" cy="40" rx="9" ry="10.5" fill="#F2B84B" />
    <circle cx="29" cy="36" r="2" fill="#FFFDF8" fillOpacity="0.7" />
    {/* Friendly eye & beak */}
    <circle cx="26.5" cy="25.5" r="2" fill="#3B2F2A" />
    <path d="M31 26L36 28L31 30Z" fill="#F2B84B" stroke="#3B2F2A" strokeWidth="1.6" strokeLinejoin="round" />
  </svg>
);

export const EggTrayGrid: React.FC<{
  filled: number;
  capacity?: number;
}> = ({ filled, capacity = 30 }) => {
  const safeFilled = Math.max(0, Math.min(capacity, filled));
  const cups = Array.from({ length: 30 }, (_, i) => i < safeFilled);

  return (
    <div
      className="grid grid-cols-6 gap-1.5 p-2.5 rounded-xl bg-[#F4EFE2] dark:bg-[#302923] border border-[#E6DDD0] dark:border-[#3E352D]"
      role="img"
      aria-label={`Egg tray with ${safeFilled} of ${capacity} cups filled`}
    >
      {cups.map((hasEgg, idx) => (
        <div
          key={idx}
          className={`aspect-square rounded-full flex items-center justify-center transition-colors ${
            hasEgg
              ? 'bg-[#FFFDF8] dark:bg-[#F5EFE6] border border-[#C8A67D] shadow-xs'
              : 'bg-[#E8E0CF] dark:bg-[#221D19] border border-dashed border-[#C7B9A5] dark:border-[#4A3F36]'
          }`}
        >
          {hasEgg && (
            <span
              className="w-2.5 h-3 rounded-full bg-[#F2B84B] inline-block"
              aria-hidden="true"
            />
          )}
        </div>
      ))}
    </div>
  );
};

export const QualityEggIcon: React.FC<{
  quality: EggQuality;
  className?: string;
}> = ({ quality, className = 'w-6 h-6' }) => {
  const fill =
    quality === 'good'
      ? '#FFFDF8'
      : quality === 'dirty'
        ? '#F4E4C8'
        : quality === 'cracked'
          ? '#FDEBE7'
          : '#EFE6D5';
  const stroke =
    quality === 'cracked' ? '#B9442D' : quality === 'dirty' ? '#8C6229' : '#4F7F5B';

  return (
    <svg viewBox="0 0 28 32" fill="none" className={className} aria-hidden="true">
      <path
        d="M14 3C8.5 3 4.5 11.5 4.5 19C4.5 25 8.5 29 14 29C19.5 29 23.5 25 23.5 19C23.5 11.5 19.5 3 14 3Z"
        fill={fill}
        stroke={stroke}
        strokeWidth="2.2"
      />
      {quality === 'dirty' && (
        <>
          <circle cx="11" cy="14" r="1.7" fill="#7D5D3B" />
          <circle cx="16.5" cy="18.5" r="2" fill="#7D5D3B" />
          <circle cx="12.5" cy="22.5" r="1.4" fill="#7D5D3B" />
        </>
      )}
      {quality === 'cracked' && (
        <path
          d="M14 7L11.5 13L16 17L13 23"
          stroke="#B9442D"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {quality === 'misshapen' && (
        <path
          d="M7.5 18Q14 15.5 20.5 18"
          stroke="#8C6229"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
};

export const SizeGradesEggs: React.FC<{
  counts: Record<EggSize, number>;
  labels: Record<EggSize, string>;
}> = ({ counts, labels }) => {
  const items: { key: EggSize; w: number; h: number }[] = [
    { key: 'small', w: 22, h: 28 },
    { key: 'medium', w: 26, h: 33 },
    { key: 'large', w: 30, h: 38 },
    { key: 'xl', w: 34, h: 43 },
  ];

  const total = Math.max(1, Object.values(counts).reduce((s, n) => s + n, 0));

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {items.map((item) => {
        const count = counts[item.key] ?? 0;
        const pct = Math.round((count / total) * 100);
        return (
          <div
            key={item.key}
            className="flex flex-col items-center justify-between p-4 rounded-2xl bg-[#F4EFE2] dark:bg-[#302923] border border-[#E6DDD0] dark:border-[#3E352D]"
          >
            <div className="h-12 flex items-end justify-center">
              <svg
                width={item.w}
                height={item.h}
                viewBox="0 0 36 44"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M18 3C10 3 4 15 4 27C4 36 10 41 18 41C26 41 32 36 32 27C32 15 26 3 18 3Z"
                  fill="#FFFDF8"
                  stroke="#4F7F5B"
                  strokeWidth="2.5"
                />
                <ellipse cx="18" cy="27" rx="6" ry="7" fill="#F2B84B" fillOpacity="0.65" />
              </svg>
            </div>
            <div className="mt-2 text-center">
              <div className="font-bold text-base text-[#3B2F2A] dark:text-[#F5EFE6]">
                {labels[item.key]}
              </div>
              <div className="text-lg font-extrabold tabular-nums text-[#3B6646] dark:text-[#86C495]">
                {count}
              </div>
              <div className="text-xs font-semibold tabular-nums text-[#5C4C44] dark:text-[#D5C8B8]">
                {pct}%
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const CoopComfortHenFace: React.FC<{
  state: CoopComfortState;
  className?: string;
}> = ({ state, className = 'w-14 h-14' }) => {
  const bg =
    state === 'happy'
      ? '#E5F2E8'
      : state === 'okay'
        ? '#FDF3DC'
        : state === 'too_hot'
          ? '#FCEAE6'
          : '#E6F0F6';
  const stroke =
    state === 'happy'
      ? '#3B6646'
      : state === 'okay'
        ? '#9A6715'
        : state === 'too_hot'
          ? '#B9442D'
          : '#376A87';

  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <circle cx="32" cy="34" r="24" fill={bg} stroke={stroke} strokeWidth="2.5" />
      {/* Comb */}
      <path
        d="M24 12C24 8.5 28 7 31 10C33 7.5 37 8 38 11.5C40.5 10.5 43 13 41 16"
        fill="#C8553D"
        stroke="#3B2F2A"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Eyes */}
      {state === 'happy' ? (
        <>
          <path d="M21 30C22.5 27.5 25.5 27.5 27 30" stroke="#3B2F2A" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M37 30C38.5 27.5 41.5 27.5 43 30" stroke="#3B2F2A" strokeWidth="2.5" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="24" cy="30" r="2.5" fill="#3B2F2A" />
          <circle cx="40" cy="30" r="2.5" fill="#3B2F2A" />
        </>
      )}
      {/* Beak */}
      <path
        d="M28 35L36 35L32 41Z"
        fill="#F2B84B"
        stroke="#3B2F2A"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Expression touch */}
      {state === 'too_hot' && (
        <path d="M47 21C49 23.5 49 26 47 27.5C45 26 45 23.5 47 21Z" fill="#376A87" />
      )}
      {state === 'too_cold' && (
        <path d="M18 44H46" stroke="#376A87" strokeWidth="3" strokeLinecap="round" strokeDasharray="3 4" />
      )}
      {state === 'happy' && (
        <>
          <circle cx="19" cy="36" r="3" fill="#F2B84B" fillOpacity="0.45" />
          <circle cx="45" cy="36" r="3" fill="#F2B84B" fillOpacity="0.45" />
        </>
      )}
    </svg>
  );
};

export const EmptyHenIllustration: React.FC<{ className?: string }> = ({
  className = 'w-28 h-28',
}) => (
  <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
    <ellipse cx="60" cy="96" rx="40" ry="9" fill="#E6DDD0" />
    {/* Cozy nest straw */}
    <path
      d="M26 88C34 98 86 98 94 88C84 82 36 82 26 88Z"
      fill="#F2B84B"
      fillOpacity="0.55"
      stroke="#8C6229"
      strokeWidth="2"
    />
    {/* Hen body resting */}
    <path
      d="M36 74C34 56 46 44 62 44C76 44 86 52 92 46C95 56 90 74 78 82C66 86 42 86 36 74Z"
      fill="#FFFDF8"
      stroke="#3B2F2A"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
    {/* Head & comb */}
    <circle cx="48" cy="42" r="12" fill="#FFFDF8" stroke="#3B2F2A" strokeWidth="2.5" />
    <path
      d="M44 30C44 26 49 25 51 28C53 25.5 57 27 56 31"
      fill="#C8553D"
      stroke="#3B2F2A"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <circle cx="44" cy="40" r="2" fill="#3B2F2A" />
    <path d="M36 42L30 44L36 46Z" fill="#F2B84B" stroke="#3B2F2A" strokeWidth="1.8" strokeLinejoin="round" />
  </svg>
);

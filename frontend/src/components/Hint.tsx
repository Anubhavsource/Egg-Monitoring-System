/*
 * From Uiverse.io by themrsami - https://uiverse.io/themrsami/wet-otter-62
 * MIT License, Copyright (c) themrsami (themrsami)
 */

import React, { useEffect, useId, useRef, useState } from 'react';

interface HintProps {
  text: string;
  label?: string;
  children?: React.ReactNode;
}

export const Hint: React.FC<HintProps> = ({
  text,
  label = 'More information',
  children,
}) => {
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState<'top' | 'bottom'>('top');
  const [align, setAlign] = useState<'center' | 'left' | 'right'>('center');
  const containerRef = useRef<HTMLDivElement>(null);
  const tooltipId = useId();

  const updatePlacement = () => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setPlacement(rect.top < 150 ? 'bottom' : 'top');
    if (rect.left < 120) {
      setAlign('left');
    } else if (window.innerWidth - rect.right < 120) {
      setAlign('right');
    } else {
      setAlign('center');
    }
  };

  useEffect(() => {
    if (!open) return;
    updatePlacement();

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [open]);

  const horizClass =
    align === 'left'
      ? 'left-0'
      : align === 'right'
        ? 'right-0'
        : 'left-1/2 -translate-x-1/2';

  const arrowHorizClass =
    align === 'left'
      ? 'left-4'
      : align === 'right'
        ? 'right-4'
        : 'left-1/2 -translate-x-1/2';

  return (
    <div
      ref={containerRef}
      className="relative inline-flex items-center"
      onMouseEnter={() => {
        updatePlacement();
        setOpen(true);
      }}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={label}
        aria-describedby={open ? tooltipId : undefined}
        aria-expanded={open}
        onClick={() => {
          updatePlacement();
          setOpen((v) => !v);
        }}
        onFocus={() => {
          updatePlacement();
          setOpen(true);
        }}
        onBlur={(e) => {
          if (!containerRef.current?.contains(e.relatedTarget as Node)) {
            setOpen(false);
          }
        }}
        className="inline-flex items-center justify-center min-w-[48px] min-h-[48px] -m-2.5 rounded-full text-[#376A87] dark:text-[#6CAAD0] hover:bg-[#376A87]/10 transition-colors focus:outline-none"
      >
        {children ?? (
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full border border-[#376A87]/40 dark:border-[#6CAAD0]/50 bg-[#376A87]/10 dark:bg-[#6CAAD0]/15 text-xs font-bold">
            ?
          </span>
        )}
      </button>

      <div
        id={tooltipId}
        role="tooltip"
        className={`absolute z-50 w-64 max-w-[82vw] pointer-events-none transition-all duration-200 ease-in-out ${horizClass} ${
          placement === 'top' ? 'bottom-full mb-2' : 'top-full mt-2'
        } ${open ? 'visible opacity-100' : 'invisible opacity-0'}`}
      >
        <div className="relative px-4 py-2.5 text-sm leading-snug text-white bg-gray-900 rounded-xl backdrop-blur-sm bg-opacity-95 border border-gray-700/60 shadow-xl">
          <div className="flex items-start space-x-2">
            <svg
              className="w-4 h-4 text-blue-400 shrink-0 mt-0.5"
              fill="currentColor"
              viewBox="0 0 20 20"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z"
                clipRule="evenodd"
              />
            </svg>
            <span>{text}</span>
          </div>
          <div
            className={`absolute w-2.5 h-2.5 bg-gray-900 border-gray-700/60 transform rotate-45 ${arrowHorizClass} ${
              placement === 'top'
                ? '-bottom-1.5 border-r border-b'
                : '-top-1.5 border-l border-t'
            }`}
          />
        </div>
      </div>
    </div>
  );
};

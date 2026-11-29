/*
 * From Uiverse.io by SouravBandyopadhyay - https://uiverse.io/SouravBandyopadhyay/rude-sloth-38
 * MIT License, Copyright (c) SouravBandyopadhyay (Sourav Bandyopadhyay)
 */

import React from 'react';
import './HourglassLoader.css';

interface HourglassLoaderProps {
  size?: 'lg' | 'sm';
  caption?: string;
  fullScreen?: boolean;
}

export const HourglassLoader: React.FC<HourglassLoaderProps> = ({
  size = 'lg',
  caption = "Gathering today's eggs...",
  fullScreen = false,
}) => {
  const content = (
    <div className="em-hourglass-wrap py-4" role="status" aria-live="polite">
      <div className={`em-hourglass-stage ${size === 'sm' ? 'em-hourglass-stage--sm' : ''}`}>
        <div className="em-hourglassBackground" aria-hidden="true">
          <div className="em-hourglassContainer">
            <div className="em-hourglassCurves" />
            <div className="em-hourglassCapTop" />
            <div className="em-hourglassGlassTop" />
            <div className="em-hourglassSand" />
            <div className="em-hourglassSandStream" />
            <div className="em-hourglassCapBottom" />
            <div className="em-hourglassGlass" />
          </div>
        </div>
      </div>
      {caption && (
        <p className="text-center font-semibold text-[#3B2F2A] dark:text-[#F5EFE6] text-base">
          {caption}
        </p>
      )}
    </div>
  );

  if (fullScreen) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-[#FBF7EE] dark:bg-[#1C1815] p-6">
        {content}
      </div>
    );
  }

  return content;
};

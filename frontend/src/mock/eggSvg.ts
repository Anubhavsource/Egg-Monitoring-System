import type { EggQuality, EggSize } from '../types';

/**
 * Generates a crisp inline SVG data URL depicting an inspected egg
 * so egg thumbnails and detail views never rely on external image hosts.
 */
export function generateEggPhotoDataUrl(
  quality: EggQuality,
  size: EggSize,
  seedNumber: number
): string {
  const tints = ['#EBD5B8', '#E4C39C', '#F2E4CE', '#DFB68B', '#F6EDE0'];
  const shellFill = tints[seedNumber % tints.length];
  const shellStroke = '#6E5340';
  const scale = size === 'small' ? 0.84 : size === 'medium' ? 0.92 : size === 'large' ? 1.0 : 1.08;

  let extraOverlay = '';
  if (quality === 'dirty') {
    extraOverlay = `
      <circle cx="86" cy="76" r="5" fill="#7D5D3B" opacity="0.65"/>
      <circle cx="110" cy="96" r="7" fill="#6F5132" opacity="0.55"/>
      <circle cx="94" cy="116" r="4" fill="#8A6A46" opacity="0.7"/>
      <ellipse cx="106" cy="68" rx="6" ry="3.5" fill="#7D5D3B" opacity="0.5" transform="rotate(20 106 68)"/>
      <circle cx="78" cy="102" r="3" fill="#6F5132" opacity="0.6"/>
    `;
  } else if (quality === 'cracked') {
    extraOverlay = `
      <path d="M98 52 L92 70 L105 84 L95 102 L106 118" stroke="#8C2F1E" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      <path d="M105 84 L118 89" stroke="#8C2F1E" stroke-width="2" stroke-linecap="round" fill="none"/>
    `;
  } else if (quality === 'misshapen') {
    extraOverlay = `
      <path d="M74 96 Q100 88 126 96" stroke="#9E7E62" stroke-width="2" fill="none" opacity="0.65"/>
      <path d="M76 105 Q100 98 124 105" stroke="#9E7E62" stroke-width="1.6" fill="none" opacity="0.5"/>
    `;
  }

  const eggPath =
    quality === 'misshapen'
      ? 'M100 34 C76 34 62 72 64 108 C65 136 80 156 100 156 C122 156 136 134 134 105 C132 72 120 34 100 34 Z'
      : 'M100 34 C78 34 63 74 63 108 C63 138 79 156 100 156 C121 156 137 138 137 108 C137 74 122 34 100 34 Z';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 180">
    <defs>
      <radialGradient id="g${seedNumber}" cx="38%" cy="32%" r="65%">
        <stop offset="0%" stop-color="#FFFDF8" stop-opacity="0.75"/>
        <stop offset="55%" stop-color="${shellFill}" stop-opacity="1"/>
        <stop offset="100%" stop-color="#C89F74" stop-opacity="1"/>
      </radialGradient>
    </defs>
    <rect width="200" height="180" rx="16" fill="#F4EFE2"/>
    <ellipse cx="100" cy="158" rx="44" ry="8" fill="#3B2F2A" opacity="0.14"/>
    <g transform="translate(100 95) scale(${scale}) translate(-100 -95)">
      <path d="${eggPath}" fill="url(#g${seedNumber})" stroke="${shellStroke}" stroke-width="2.5"/>
      ${extraOverlay}
    </g>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

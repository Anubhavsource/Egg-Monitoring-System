import type {
  ComfortLimits,
  CoopComfortState,
  EggSize,
  SizeGradeLimits,
  TempUnit,
  WeightUnit,
} from '../types';

/**
 * Normalizes user-entered server address (e.g., "192.168.1.25:8000" or "https://farm.local")
 * into a clean base API URL ending in /api/v1 without trailing slash.
 */
export function normalizeServerUrl(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';

  // Preserve same-origin API paths used by the packaged dashboard and Vite proxy.
  if (trimmed === '/api/v1' || trimmed.startsWith('/api/v1/')) {
    return trimmed.replace(/\/+$/, '');
  }

  let withProtocol = trimmed;
  if (!/^https?:\/\//i.test(withProtocol)) {
    withProtocol = `http://${withProtocol}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(withProtocol);
  } catch {
    throw new Error('Please enter a valid server address such as 192.168.1.25:8000');
  }

  let pathname = parsed.pathname.replace(/\/+$/, '');
  if (!pathname || pathname === '/') {
    pathname = '/api/v1';
  } else if (!pathname.endsWith('/api/v1')) {
    pathname = `${pathname}/api/v1`;
  }

  return `${parsed.protocol}//${parsed.host}${pathname}`;
}

export function classifyEggSize(weightGrams: number, limits: SizeGradeLimits): EggSize {
  if (weightGrams < limits.smallMaxG) return 'small';
  if (weightGrams < limits.mediumMaxG) return 'medium';
  if (weightGrams < limits.largeMaxG) return 'large';
  return 'xl';
}

export function convertWeight(
  grams: number,
  unit: WeightUnit,
  decimals = 1
): { value: number; formatted: string } {
  if (unit === 'oz') {
    const oz = grams / 28.3495;
    const rounded = Number(oz.toFixed(decimals));
    return { value: rounded, formatted: `${rounded.toFixed(decimals)} oz` };
  }
  const rounded = Number(grams.toFixed(decimals));
  return { value: rounded, formatted: `${rounded.toFixed(decimals)} g` };
}

export function convertTotalWeight(
  grams: number,
  unit: WeightUnit
): { value: number; formatted: string } {
  if (unit === 'oz') {
    const lbs = grams / 453.592;
    if (lbs >= 1) {
      return { value: Number(lbs.toFixed(2)), formatted: `${lbs.toFixed(2)} lb` };
    }
    const oz = grams / 28.3495;
    return { value: Number(oz.toFixed(1)), formatted: `${oz.toFixed(1)} oz` };
  }
  if (grams >= 1000) {
    const kg = grams / 1000;
    return { value: Number(kg.toFixed(2)), formatted: `${kg.toFixed(2)} kg` };
  }
  return { value: Math.round(grams), formatted: `${Math.round(grams)} g` };
}

export function convertTemp(
  celsius: number,
  unit: TempUnit,
  decimals = 1
): { value: number; formatted: string } {
  if (unit === 'F') {
    const f = (celsius * 9) / 5 + 32;
    const rounded = Number(f.toFixed(decimals));
    return { value: rounded, formatted: `${rounded.toFixed(decimals)}°F` };
  }
  const rounded = Number(celsius.toFixed(decimals));
  return { value: rounded, formatted: `${rounded.toFixed(decimals)}°C` };
}

export function getCoopComfortStatus(
  tempC: number,
  humidityPct: number,
  limits: ComfortLimits
): CoopComfortState {
  if (tempC > limits.tempMaxC) return 'too_hot';
  if (tempC < limits.tempMinC) return 'too_cold';
  const tempBuffer = 2;
  const nearHot = tempC >= limits.tempMaxC - tempBuffer;
  const nearCold = tempC <= limits.tempMinC + tempBuffer;
  const badHumidity = humidityPct < limits.humidityMinPct || humidityPct > limits.humidityMaxPct;
  if (nearHot || nearCold || badHumidity) return 'okay';
  return 'happy';
}

export function getGreetingKey(hour: number): 'morning' | 'afternoon' | 'evening' {
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  return 'evening';
}

export function explainConnectionFailure(
  error: unknown,
  targetUrl: string,
  currentPageProtocol: string
): { headline: string; reasons: string[]; mixedContentFix?: string } {
  const isMixedContent =
    currentPageProtocol === 'https:' && targetUrl.trim().toLowerCase().startsWith('http://');

  const reasons: string[] = [
    'The farm server is not running right now.',
    'Your phone or computer is not on the same Wi-Fi network as the farm server.',
    'The server address or port number has a typo.',
    'The farm server is blocking requests from this web page (CORS setting).',
  ];

  if (isMixedContent) {
    reasons.unshift('This page is open over https while your farm server uses http (web browsers block that for safety).');
    return {
      headline: 'Browser blocked the http connection from this https page.',
      reasons,
      mixedContentFix:
        "To fix this, put the built app inside the backend's frontend/dist folder so both share one address, or open this app from http on the same network.",
    };
  }

  const message = error instanceof Error ? error.message.toLowerCase() : '';
  if (message.includes('timeout') || message.includes('abort')) {
    return {
      headline: 'The farm server took too long to answer.',
      reasons,
    };
  }

  return {
    headline: 'Could not reach the farm server.',
    reasons,
  };
}

export function formatLocalTime(isoUtc: string): string {
  const d = new Date(isoUtc);
  if (Number.isNaN(d.getTime())) return isoUtc;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatLocalDateTime(isoUtc: string): string {
  const d = new Date(isoUtc);
  if (Number.isNaN(d.getTime())) return isoUtc;
  return d.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function rowsToCsv(headers: string[], rows: (string | number | boolean | null | undefined)[][]): string {
  const escape = (cell: string | number | boolean | null | undefined) => {
    const str = cell === null || cell === undefined ? '' : String(cell);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [headers.map(escape).join(',')];
  for (const row of rows) {
    lines.push(row.map(escape).join(','));
  }
  return lines.join('\n');
}

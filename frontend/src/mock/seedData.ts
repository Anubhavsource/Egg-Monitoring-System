import { FARM_NAME } from '../config';
import type {
  AlertItem,
  CollectionBatch,
  CoopInfo,
  DeviceNode,
  EggQuality,
  EggRecord,
  EnvironmentPoint,
  FarmSettings,
  InsightItem,
} from '../types';
import { classifyEggSize } from '../utils/calculations';
import { generateEggPhotoDataUrl } from './eggSvg';

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export interface DailyAggregate {
  dateStr: string;
  dateIso: string;
  eggs: number;
  totalWeightG: number;
  avgWeightG: number;
  goodCount: number;
  dirtyCount: number;
  crackedCount: number;
  misshapenCount: number;
  tempC: number;
  humidityPct: number;
  lightHours: number;
}

export const INITIAL_SETTINGS: FarmSettings = {
  farmName: FARM_NAME,
  henCount: 200,
  weightUnit: 'g',
  tempUnit: 'C',
  language: 'en',
  textSize: 'normal',
  theme: 'light',
  liveUpdates: true,
  alertSound: false,
  sizeLimits: {
    smallMaxG: 53,
    mediumMaxG: 63,
    largeMaxG: 73,
  },
  comfortLimits: {
    tempMinC: 12,
    tempMaxC: 27,
    humidityMinPct: 45,
    humidityMaxPct: 75,
    lightTargetHours: 15,
  },
};

export const INITIAL_COOPS: CoopInfo[] = [
  {
    id: 'coop-main',
    name: 'Main Barn Coop',
    henCount: 200,
    breed: 'Rhode Island Red & Isa Brown',
  },
];

export function buildSeedData(now: Date = new Date()) {
  const rand = seededRandom(20261128);
  const dailyHistory: DailyAggregate[] = [];

  // 365 days of historical daily records (ending yesterday)
  for (let daysAgo = 365; daysAgo >= 1; daysAgo--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo);
    const month = d.getMonth();
    // Seasonal laying curve: spring/summer slightly higher, late autumn slight molt dip
    const seasonalFactor = 1 + 0.08 * Math.sin(((month - 2) / 12) * Math.PI * 2);
    const baseEggs = Math.round(158 * seasonalFactor + (rand() - 0.5) * 16);
    const eggs = Math.max(110, Math.min(188, baseEggs));
    const avgWeightG = Number((57.6 + (rand() - 0.5) * 2.4).toFixed(1));
    const crackedCount = Math.max(1, Math.round(eggs * (0.025 + rand() * 0.015)));
    const dirtyCount = Math.max(2, Math.round(eggs * (0.042 + rand() * 0.022)));
    const misshapenCount = Math.max(0, Math.round(eggs * (0.008 + rand() * 0.008)));
    const goodCount = Math.max(0, eggs - crackedCount - dirtyCount - misshapenCount);

    const tempC = Number((17 + 7 * Math.sin(((month - 3) / 12) * Math.PI * 2) + (rand() - 0.5) * 2.5).toFixed(1));
    const humidityPct = Math.round(56 + (rand() - 0.5) * 16);
    const lightHours = Number((14.2 + 1.4 * Math.sin(((month - 2) / 12) * Math.PI * 2) + (rand() - 0.5) * 0.4).toFixed(1));

    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');

    dailyHistory.push({
      dateStr: `${yyyy}-${mm}-${dd}`,
      dateIso: d.toISOString(),
      eggs,
      totalWeightG: Math.round(eggs * avgWeightG),
      avgWeightG,
      goodCount,
      dirtyCount,
      crackedCount,
      misshapenCount,
      tempC,
      humidityPct,
      lightHours,
    });
  }

  // Generate today's individual egg records up to current hour (or at least morning batch)
  const currentHour = now.getHours();
  const hourlyWeights = [
    0, 0, 0, 0, 0, 2, 10, 24, 34, 32, 24, 16, 10, 7, 5, 4, 2, 1, 0, 0, 0, 0, 0, 0,
  ];
  const eggsToday: EggRecord[] = [];
  let eggSeq = 1;

  const morningBatchId = 'batch-today-1';
  const morningBatchLabel = 'Morning Collection';
  const middayBatchId = 'batch-today-2';
  const middayBatchLabel = 'Midday Collection';

  // Ensure at least ~96 eggs even if opened very early in morning so demo looks vibrant, or follow hour curve
  const effectiveHour = Math.max(currentHour, 10);
  for (let h = 5; h <= effectiveHour; h++) {
    const targetForHour = hourlyWeights[h] || 0;
    const count = h === currentHour ? Math.max(1, Math.round(targetForHour * (now.getMinutes() / 60))) : targetForHour;

    for (let i = 0; i < count; i++) {
      const minute = Math.min(58, Math.floor((i / Math.max(1, count)) * 55 + rand() * 4));
      const ts = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, minute, Math.floor(rand() * 50));
      if (ts.getTime() > now.getTime()) {
        ts.setTime(now.getTime() - (i + 1) * 60000);
      }
      const weightG = Number((58.2 + (rand() - 0.48) * 14).toFixed(1));
      const size = classifyEggSize(weightG, INITIAL_SETTINGS.sizeLimits);

      const qRoll = rand();
      let quality: EggQuality = 'good';
      let qualityScore = Math.round(88 + rand() * 12);
      if (qRoll < 0.032) {
        quality = 'cracked';
        qualityScore = Math.round(32 + rand() * 20);
      } else if (qRoll < 0.084) {
        quality = 'dirty';
        qualityScore = Math.round(60 + rand() * 16);
      } else if (qRoll < 0.098) {
        quality = 'misshapen';
        qualityScore = Math.round(68 + rand() * 14);
      }

      const lengthMm = Number((55 + (weightG - 55) * 0.28 + (rand() - 0.5) * 2).toFixed(1));
      const widthMm = Number((42.5 + (weightG - 55) * 0.18 + (rand() - 0.5) * 1.4).toFixed(1));
      const batchId = h < 10 ? morningBatchId : middayBatchId;
      const batchLabel = h < 10 ? morningBatchLabel : middayBatchLabel;

      eggsToday.push({
        id: `egg-${eggSeq}`,
        timestamp: ts.toISOString(),
        weightG,
        size,
        quality,
        qualityScore,
        lengthMm,
        widthMm,
        collectionBatchId: batchId,
        collectionBatchLabel: batchLabel,
        imageUrl: generateEggPhotoDataUrl(quality, size, eggSeq),
        isValid: true,
      });
      eggSeq++;
    }
  }

  // Also include yesterday's last ~40 eggs so pagination & date filter have plenty of rows
  const yesterdayEggs: EggRecord[] = [];
  for (let i = 0; i < 42; i++) {
    const h = 6 + Math.floor(i / 4);
    const m = (i * 13) % 58;
    const ts = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, h, m, 15);
    const weightG = Number((57.8 + (rand() - 0.5) * 13).toFixed(1));
    const size = classifyEggSize(weightG, INITIAL_SETTINGS.sizeLimits);
    const qRoll = rand();
    const quality: EggQuality =
      qRoll < 0.035 ? 'cracked' : qRoll < 0.085 ? 'dirty' : qRoll < 0.1 ? 'misshapen' : 'good';
    const qualityScore =
      quality === 'good'
        ? Math.round(88 + rand() * 11)
        : quality === 'cracked'
          ? Math.round(35 + rand() * 18)
          : Math.round(62 + rand() * 14);

    yesterdayEggs.push({
      id: `egg-y-${i + 1}`,
      timestamp: ts.toISOString(),
      weightG,
      size,
      quality,
      qualityScore,
      lengthMm: Number((55 + (weightG - 55) * 0.26).toFixed(1)),
      widthMm: Number((42.4 + (weightG - 55) * 0.17).toFixed(1)),
      collectionBatchId: 'batch-y-1',
      collectionBatchLabel: 'Yesterday Morning',
      imageUrl: generateEggPhotoDataUrl(quality, size, eggSeq + i),
      isValid: true,
    });
  }

  const allEggs = [...eggsToday, ...yesterdayEggs].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  // Environment hourly points for today
  const envHistoryToday: EnvironmentPoint[] = [];
  for (let h = 0; h <= Math.max(currentHour, 10); h++) {
    const ts = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, 0, 0);
    const tempC = Number((16.8 + 4.4 * Math.sin(((h - 7) / 24) * Math.PI * 2) + (rand() - 0.5) * 0.6).toFixed(1));
    const humidityPct = Math.round(62 - 9 * Math.sin(((h - 7) / 24) * Math.PI * 2) + (rand() - 0.5) * 3);
    const isLit = h >= 5 && h <= 20;
    const lightLux = isLit ? Math.round(180 + 240 * Math.sin(((h - 5) / 15) * Math.PI)) : 2;
    envHistoryToday.push({
      timestamp: ts.toISOString(),
      temperatureC: tempC,
      humidityPct,
      lightLux: Math.max(2, lightLux),
    });
  }

  // Collections
  const morningEggs = eggsToday.filter((e) => e.collectionBatchId === morningBatchId);
  const middayEggs = eggsToday.filter((e) => e.collectionBatchId === middayBatchId);

  const collections: CollectionBatch[] = [
    {
      id: middayBatchId,
      label: 'Midday Collection',
      startedAt: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 10, 0, 0).toISOString(),
      closedAt: null,
      status: 'open',
      eggCount: middayEggs.length,
      totalWeightG: Math.round(middayEggs.reduce((s, e) => s + e.weightG, 0)),
      avgWeightG: middayEggs.length
        ? Number((middayEggs.reduce((s, e) => s + e.weightG, 0) / middayEggs.length).toFixed(1))
        : 0,
      goodPct: middayEggs.length
        ? Math.round((middayEggs.filter((e) => e.quality === 'good').length / middayEggs.length) * 100)
        : 100,
    },
    {
      id: morningBatchId,
      label: 'Morning Collection',
      startedAt: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 6, 0, 0).toISOString(),
      closedAt: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9, 45, 0).toISOString(),
      status: 'closed',
      eggCount: morningEggs.length,
      totalWeightG: Math.round(morningEggs.reduce((s, e) => s + e.weightG, 0)),
      avgWeightG: morningEggs.length
        ? Number((morningEggs.reduce((s, e) => s + e.weightG, 0) / morningEggs.length).toFixed(1))
        : 58.1,
      goodPct: morningEggs.length
        ? Math.round((morningEggs.filter((e) => e.quality === 'good').length / morningEggs.length) * 100)
        : 93,
    },
    {
      id: 'batch-y-2',
      label: 'Yesterday Afternoon',
      startedAt: new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12, 15, 0).toISOString(),
      closedAt: new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 16, 30, 0).toISOString(),
      status: 'closed',
      eggCount: 54,
      totalWeightG: 3142,
      avgWeightG: 58.2,
      goodPct: 92,
    },
    {
      id: 'batch-y-1',
      label: 'Yesterday Morning',
      startedAt: new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 6, 15, 0).toISOString(),
      closedAt: new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 10, 5, 0).toISOString(),
      status: 'closed',
      eggCount: 102,
      totalWeightG: 5905,
      avgWeightG: 57.9,
      goodPct: 94,
    },
  ];

  const insights: InsightItem[] = [
    {
      id: 'ins-1',
      rank: 1,
      title: 'Peak laying happens between 8:00 AM and 10:30 AM',
      explanation: 'Over 64% of your daily eggs arrive in the morning window. Collecting right around 10:30 AM keeps trays below 75% full.',
      suggestedAction: 'Close your morning tray collection at 10:30 AM to cut accidental shell bumps.',
      metricValue: '64% before 10:30 AM',
      category: 'collection',
    },
    {
      id: 'ins-2',
      rank: 2,
      title: 'Good-quality rate is steady at 92% this week',
      explanation: 'Cracked eggs remain low (about 3%), and dirty shells appear mostly after damp morning runs.',
      suggestedAction: 'Add a fresh layer of dry shavings in nest boxes 2 and 3 this afternoon.',
      metricValue: '92% clean & whole',
      category: 'quality',
    },
    {
      id: 'ins-3',
      rank: 3,
      title: 'Average egg weight gained 0.9 g over the past 14 days',
      explanation: 'Your younger hens are settling into full Large-grade weights right around 58–60 g.',
      suggestedAction: 'Keep crushed oyster shell topped up so shell thickness keeps pace with larger eggs.',
      metricValue: '+0.9 g / egg',
      category: 'production',
    },
    {
      id: 'ins-4',
      rank: 4,
      title: 'Coop temperature stayed inside the happy range all week',
      explanation: 'Daytime temperatures stayed between 15°C and 22°C with gentle humidity around 58%.',
      suggestedAction: 'No ventilation changes needed today.',
      metricValue: '15–22°C comfortable',
      category: 'coop',
    },
  ];

  const alerts: AlertItem[] = [
    {
      id: 'alert-1',
      timestamp: new Date(now.getTime() - 25 * 60000).toISOString(),
      title: 'Egg tray is getting full',
      explanation: 'The collection tray at the scale is filling up and should be emptied before the next busy wave.',
      suggestedAction: 'Swap in an empty 30-cup tray and close the current collection batch.',
      severity: 'warning',
      acknowledged: false,
      acknowledgedAt: null,
      metricBadge: '22 / 30 cups',
    },
    {
      id: 'alert-2',
      timestamp: new Date(now.getTime() - 95 * 60000).toISOString(),
      title: 'A few dirty shells detected this morning',
      explanation: 'Three eggs from the morning batch had light soil spots on the shell.',
      suggestedAction: 'Check the coop entrance mat and refresh straw in the corner nest box.',
      severity: 'info',
      acknowledged: false,
      acknowledgedAt: null,
      metricBadge: '3 dirty eggs',
    },
    {
      id: 'alert-3',
      timestamp: new Date(now.getTime() - 24 * 3600 * 1000).toISOString(),
      title: 'Afternoon coop warmth peaked near 25°C',
      explanation: 'Yesterday afternoon warmed up slightly faster than the morning average.',
      suggestedAction: 'Open the upper ridge vent on sunny afternoons.',
      severity: 'info',
      acknowledged: true,
      acknowledgedAt: new Date(now.getTime() - 20 * 3600 * 1000).toISOString(),
      metricBadge: '25.2°C peak',
    },
  ];

  const devices: DeviceNode[] = [
    {
      id: 'dev-scale',
      name: 'Egg Tray Scale',
      kind: 'scale_sensor',
      online: true,
      lastSeenAt: new Date(now.getTime() - 12 * 1000).toISOString(),
      wifiStrengthLabel: 'Strong',
      wifiDbm: -52,
      firmwareVersion: 'v2.4.1',
      canTare: true,
    },
    {
      id: 'dev-camera',
      name: 'Nest Inspection Camera',
      kind: 'camera_node',
      online: true,
      lastSeenAt: new Date(now.getTime() - 18 * 1000).toISOString(),
      wifiStrengthLabel: 'Good',
      wifiDbm: -63,
      firmwareVersion: 'v2.4.1',
      canTare: false,
    },
    {
      id: 'dev-coop',
      name: 'Coop Climate Sensor',
      kind: 'coop_sensor',
      online: true,
      lastSeenAt: new Date(now.getTime() - 40 * 1000).toISOString(),
      wifiStrengthLabel: 'Strong',
      wifiDbm: -56,
      firmwareVersion: 'v1.9.0',
      canTare: false,
    },
  ];

  return {
    dailyHistory,
    allEggs,
    envHistoryToday,
    collections,
    insights,
    alerts,
    devices,
    nextEggSeq: eggSeq + 100,
  };
}

export interface EnvironmentPointCompat extends EnvironmentPoint {}

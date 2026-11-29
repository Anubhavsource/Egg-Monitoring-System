import type {
  AlertItem,
  CollectionBatch,
  CollectionTimesSummary,
  CoopEnvironment,
  CoopInfo,
  DashboardToday,
  DataTableResponse,
  DeviceNode,
  EggQuality,
  EggRecord,
  EggSize,
  EnvironmentPoint,
  FarmSettings,
  GradeDistributionItem,
  HealthResponse,
  InsightItem,
  LoginResponse,
  PaginationMeta,
  QualityBreakdownPoint,
  QualityTrendPoint,
  TimeseriesMetric,
  TimeseriesResponse,
  TimeRange,
  UserProfile,
  WeightTrendPoint,
} from '../types';
import { getCoopComfortStatus } from '../utils/calculations';
import { INITIAL_SETTINGS } from '../mock/seedData';
import { generateEggPhotoDataUrl } from '../mock/eggSvg';

type RawObj = Record<string, any>;

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function str(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : v != null ? String(v) : fallback;
}

function normalizeSize(raw: unknown): EggSize {
  const s = str(raw, 'medium').toLowerCase();
  if (s === 'small' || s === 's') return 'small';
  if (s === 'large' || s === 'l') return 'large';
  if (s === 'xl' || s === 'extra_large' || s === 'extra large') return 'xl';
  return 'medium';
}

function normalizeQuality(raw: unknown): EggQuality {
  const q = str(raw, 'good').toLowerCase();
  if (q === 'dirty') return 'dirty';
  if (q === 'cracked') return 'cracked';
  if (q === 'misshapen' || q === 'irregular') return 'misshapen';
  return 'good';
}

export function adaptHealth(raw: RawObj): HealthResponse {
  return {
    status: raw.status === 'degraded' ? 'degraded' : 'ok',
    version: raw.version ? str(raw.version) : undefined,
    serverTimeUtc: str(raw.serverTimeUtc ?? raw.server_time_utc, new Date().toISOString()),
    farmName: raw.farmName ?? raw.farm_name,
  };
}

export function adaptLogin(raw: RawObj): LoginResponse {
  const u = raw.user ?? {};
  return {
    token: str(raw.token ?? raw.access_token),
    user: {
      username: str(u.username ?? raw.username ?? 'farmer'),
      displayName: str(u.displayName ?? u.display_name ?? u.username ?? 'Farmer'),
      role: 'farmer',
    },
  };
}

export function adaptUser(raw: RawObj): UserProfile {
  return {
    username: str(raw.username ?? 'farmer'),
    displayName: str(raw.displayName ?? raw.display_name ?? raw.username ?? 'Farmer'),
    role: 'farmer',
  };
}

export function adaptEnvironment(raw: RawObj): CoopEnvironment {
  const tempC = num(raw.temperatureC ?? raw.temperature_c ?? raw.temperature ?? raw.temp_c, 19.5);
  const humidityPct = num(raw.humidityPct ?? raw.humidity_pct ?? raw.humidity, 58);
  const comfort =
    raw.comfort && ['happy', 'okay', 'too_hot', 'too_cold'].includes(raw.comfort)
      ? raw.comfort
      : getCoopComfortStatus(tempC, humidityPct, INITIAL_SETTINGS.comfortLimits);

  return {
    timestamp: str(raw.timestamp ?? raw.recorded_at, new Date().toISOString()),
    temperatureC: tempC,
    humidityPct,
    lightLux: num(raw.lightLux ?? raw.light_lux ?? raw.light, 220),
    lightHoursToday: num(raw.lightHoursToday ?? raw.light_hours_today, 10),
    lightTargetHours: num(raw.lightTargetHours ?? raw.light_target_hours, 15),
    comfort,
  };
}

export function adaptDashboardToday(raw: RawObj): DashboardToday {
  const envRaw = raw.environment ?? raw.latest_environment ?? {};
  const grades = raw.gradeCounts ?? raw.grade_counts ?? {};
  return {
    dateIso: str(raw.dateIso ?? raw.date_iso ?? raw.date, new Date().toISOString()),
    eggsToday: num(raw.eggsToday ?? raw.eggs_today),
    eggsYesterday: num(raw.eggsYesterday ?? raw.eggs_yesterday),
    changePctVsYesterday: num(raw.changePctVsYesterday ?? raw.change_pct_vs_yesterday),
    avgWeightG: num(raw.avgWeightG ?? raw.avg_weight_g),
    goodQualityPct: num(raw.goodQualityPct ?? raw.good_quality_pct, 100),
    dirtyCount: num(raw.dirtyCount ?? raw.dirty_count),
    crackedCount: num(raw.crackedCount ?? raw.cracked_count),
    misshapenCount: num(raw.misshapenCount ?? raw.misshapen_count),
    lastCollectionAt: raw.lastCollectionAt ?? raw.last_collection_at ?? null,
    trayCount: num(raw.trayCount ?? raw.tray_count),
    trayCapacity: num(raw.trayCapacity ?? raw.tray_capacity, 30),
    trayFillPct: num(raw.trayFillPct ?? raw.tray_fill_pct),
    henCount: num(raw.henCount ?? raw.hen_count, 200),
    henDayPct: num(raw.henDayPct ?? raw.hen_day_pct),
    environment: adaptEnvironment(envRaw),
    gradeCounts: {
      small: num(grades.small),
      medium: num(grades.medium),
      large: num(grades.large),
      xl: num(grades.xl),
    },
  };
}

export function adaptTimeseries(
  raw: RawObj,
  metric: TimeseriesMetric,
  range: TimeRange
): TimeseriesResponse {
  const mapPoints = (arr: any[]) =>
    (Array.isArray(arr) ? arr : []).map((p) => ({
      label: str(p.label),
      start: str(p.start),
      value: num(p.value),
    }));

  const s = raw.summary ?? {};
  return {
    metric: (raw.metric as TimeseriesMetric) ?? metric,
    range: (raw.range as TimeRange) ?? range,
    bucket: raw.bucket === 'hour' || raw.bucket === 'month' ? raw.bucket : 'day',
    unit: str(raw.unit),
    points: mapPoints(raw.points),
    previousPoints: mapPoints(raw.previousPoints ?? raw.previous_points),
    summary: {
      total: num(s.total),
      average: num(s.average),
      bestBucket: str(s.bestBucket ?? s.best_bucket, '—'),
      worstBucket: str(s.worstBucket ?? s.worst_bucket, '—'),
      changePctVsPrevious: num(s.changePctVsPrevious ?? s.change_pct_vs_previous),
    },
  };
}

export function adaptEgg(raw: RawObj, idx = 1): EggRecord {
  const size = normalizeSize(raw.size ?? raw.grade);
  const quality = normalizeQuality(raw.quality ?? raw.quality_label);
  const id = str(raw.id ?? `egg-${idx}`);
  const imgUrl = raw.imageUrl ?? raw.image_url;

  return {
    id,
    timestamp: str(raw.timestamp ?? raw.created_at, new Date().toISOString()),
    weightG: num(raw.weightG ?? raw.weight_g, 58),
    size,
    quality,
    qualityScore: num(raw.qualityScore ?? raw.quality_score, 90),
    lengthMm: num(raw.lengthMm ?? raw.length_mm, 56),
    widthMm: num(raw.widthMm ?? raw.width_mm, 43),
    collectionBatchId: str(raw.collectionBatchId ?? raw.collection_batch_id, 'batch-1'),
    collectionBatchLabel: str(raw.collectionBatchLabel ?? raw.collection_batch_label, 'Collection'),
    imageUrl: typeof imgUrl === 'string' && imgUrl ? imgUrl : generateEggPhotoDataUrl(quality, size, idx),
    isValid: raw.isValid !== undefined ? Boolean(raw.isValid) : raw.is_valid !== undefined ? Boolean(raw.is_valid) : true,
  };
}

export function adaptPagination(raw: RawObj | undefined, fallbackTotal: number): PaginationMeta {
  return {
    limit: num(raw?.limit, 20),
    offset: num(raw?.offset, 0),
    total: num(raw?.total, fallbackTotal),
  };
}

export function adaptQualityBreakdown(raw: any[]): QualityBreakdownPoint[] {
  return (Array.isArray(raw) ? raw : []).map((p) => ({
    label: str(p.label),
    start: str(p.start),
    good: num(p.good),
    dirty: num(p.dirty),
    cracked: num(p.cracked),
    misshapen: num(p.misshapen),
  }));
}

export function adaptQualityTrend(raw: any[]): QualityTrendPoint[] {
  return (Array.isArray(raw) ? raw : []).map((p) => ({
    label: str(p.label),
    start: str(p.start),
    score: num(p.score),
    goodPct: num(p.goodPct ?? p.good_pct),
  }));
}

export function adaptCollectionTimes(raw: RawObj): CollectionTimesSummary {
  const windows = Array.isArray(raw.windows) ? raw.windows : [];
  return {
    typicalFirstEggTime: str(raw.typicalFirstEggTime ?? raw.typical_first_egg_time, '06:00 AM'),
    typicalLastEggTime: str(raw.typicalLastEggTime ?? raw.typical_last_egg_time, '04:00 PM'),
    peakWindow: str(raw.peakWindow ?? raw.peak_window, '08:30 AM – 10:30 AM'),
    windows: windows.map((w: RawObj) => ({
      hourLabel: str(w.hourLabel ?? w.hour_label),
      eggCount: num(w.eggCount ?? w.egg_count),
      recommended: Boolean(w.recommended),
    })),
  };
}

export function adaptWeightTrend(raw: any[]): WeightTrendPoint[] {
  return (Array.isArray(raw) ? raw : []).map((w) => ({
    label: str(w.label),
    avgWeightG: num(w.avgWeightG ?? w.avg_weight_g),
    minWeightG: num(w.minWeightG ?? w.min_weight_g),
    maxWeightG: num(w.maxWeightG ?? w.max_weight_g),
  }));
}

export function adaptGradeDistribution(raw: any[]): GradeDistributionItem[] {
  return (Array.isArray(raw) ? raw : []).map((g) => ({
    size: normalizeSize(g.size ?? g.grade),
    count: num(g.count),
    pct: num(g.pct),
  }));
}

export function adaptCollectionBatch(raw: RawObj): CollectionBatch {
  return {
    id: str(raw.id),
    label: str(raw.label ?? raw.name ?? 'Collection'),
    startedAt: str(raw.startedAt ?? raw.started_at),
    closedAt: raw.closedAt ?? raw.closed_at ?? null,
    status: raw.status === 'open' ? 'open' : 'closed',
    eggCount: num(raw.eggCount ?? raw.egg_count),
    totalWeightG: num(raw.totalWeightG ?? raw.total_weight_g),
    avgWeightG: num(raw.avgWeightG ?? raw.avg_weight_g),
    goodPct: num(raw.goodPct ?? raw.good_pct, 100),
  };
}

export function adaptEnvironmentHistory(raw: any[]): EnvironmentPoint[] {
  return (Array.isArray(raw) ? raw : []).map((p) => ({
    timestamp: str(p.timestamp ?? p.recorded_at),
    temperatureC: num(p.temperatureC ?? p.temperature_c),
    humidityPct: num(p.humidityPct ?? p.humidity_pct),
    lightLux: num(p.lightLux ?? p.light_lux),
  }));
}

export function adaptInsights(raw: any[]): InsightItem[] {
  return (Array.isArray(raw) ? raw : []).map((i, idx) => ({
    id: str(i.id ?? `ins-${idx}`),
    rank: num(i.rank, idx + 1),
    title: str(i.title),
    explanation: str(i.explanation ?? i.description),
    suggestedAction: str(i.suggestedAction ?? i.suggested_action),
    metricValue: str(i.metricValue ?? i.metric_value),
    category: i.category ?? 'production',
  }));
}

export function adaptAlerts(raw: any[]): AlertItem[] {
  return (Array.isArray(raw) ? raw : []).map((a, idx) => ({
    id: str(a.id ?? `alert-${idx}`),
    timestamp: str(a.timestamp ?? a.created_at),
    title: str(a.title),
    explanation: str(a.explanation ?? a.message),
    suggestedAction: str(a.suggestedAction ?? a.suggested_action),
    severity: a.severity === 'urgent' || a.severity === 'warning' ? a.severity : 'info',
    acknowledged: Boolean(a.acknowledged ?? a.acked),
    acknowledgedAt: a.acknowledgedAt ?? a.acknowledged_at ?? null,
    metricBadge: str(a.metricBadge ?? a.metric_badge),
  }));
}

export function adaptDevices(raw: any[]): DeviceNode[] {
  return (Array.isArray(raw) ? raw : []).map((d, idx) => ({
    id: str(d.id ?? `dev-${idx}`),
    name: str(d.name),
    kind: d.kind ?? 'coop_sensor',
    online: Boolean(d.online),
    lastSeenAt: str(d.lastSeenAt ?? d.last_seen_at),
    wifiStrengthLabel: d.wifiStrengthLabel ?? d.wifi_strength_label ?? 'Good',
    wifiDbm: num(d.wifiDbm ?? d.wifi_dbm, -60),
    firmwareVersion: str(d.firmwareVersion ?? d.firmware_version, 'v1.0.0'),
    canTare: Boolean(d.canTare ?? d.can_tare),
  }));
}

export function adaptSettings(raw: RawObj): FarmSettings {
  const sl = raw.sizeLimits ?? raw.size_limits ?? {};
  const cl = raw.comfortLimits ?? raw.comfort_limits ?? {};
  return {
    ...INITIAL_SETTINGS,
    ...raw,
    farmName: str(raw.farmName ?? raw.farm_name, INITIAL_SETTINGS.farmName),
    henCount: num(raw.henCount ?? raw.hen_count, INITIAL_SETTINGS.henCount),
    weightUnit: raw.weightUnit === 'oz' || raw.weight_unit === 'oz' ? 'oz' : 'g',
    tempUnit: raw.tempUnit === 'F' || raw.temp_unit === 'F' ? 'F' : 'C',
    language: raw.language === 'es' ? 'es' : 'en',
    textSize: raw.textSize ?? raw.text_size ?? 'normal',
    theme: raw.theme === 'dark' ? 'dark' : 'light',
    liveUpdates: raw.liveUpdates ?? raw.live_updates ?? true,
    alertSound: raw.alertSound ?? raw.alert_sound ?? false,
    sizeLimits: {
      smallMaxG: num(sl.smallMaxG ?? sl.small_max_g, 53),
      mediumMaxG: num(sl.mediumMaxG ?? sl.medium_max_g, 63),
      largeMaxG: num(sl.largeMaxG ?? sl.large_max_g, 73),
    },
    comfortLimits: {
      tempMinC: num(cl.tempMinC ?? cl.temp_min_c, 12),
      tempMaxC: num(cl.tempMaxC ?? cl.temp_max_c, 27),
      humidityMinPct: num(cl.humidityMinPct ?? cl.humidity_min_pct, 45),
      humidityMaxPct: num(cl.humidityMaxPct ?? cl.humidity_max_pct, 75),
      lightTargetHours: num(cl.lightTargetHours ?? cl.light_target_hours, 15),
    },
  };
}

export function adaptCoops(raw: any[]): CoopInfo[] {
  return (Array.isArray(raw) ? raw : []).map((c, idx) => ({
    id: str(c.id ?? `coop-${idx}`),
    name: str(c.name ?? 'Main Coop'),
    henCount: num(c.henCount ?? c.hen_count, 200),
    breed: str(c.breed ?? 'Layer Flock'),
  }));
}

export function adaptDataTable(raw: RawObj, page?: PaginationMeta): DataTableResponse {
  return {
    source: raw.source ?? 'eggs',
    columns: Array.isArray(raw.columns) ? raw.columns : [],
    rows: Array.isArray(raw.rows) ? raw.rows : [],
    page: page ?? { limit: 20, offset: 0, total: Array.isArray(raw.rows) ? raw.rows.length : 0 },
  };
}

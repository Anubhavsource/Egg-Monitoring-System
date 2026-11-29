export type LanguageCode = 'en' | 'es';
export type TextSizeOption = 'normal' | 'large' | 'xlarge';
export type ThemeMode = 'light' | 'dark';
export type WeightUnit = 'g' | 'oz';
export type TempUnit = 'C' | 'F';

export type EggSize = 'small' | 'medium' | 'large' | 'xl';
export type EggQuality = 'good' | 'dirty' | 'cracked' | 'misshapen';
export type CoopComfortState = 'happy' | 'okay' | 'too_hot' | 'too_cold';
export type AlertSeverity = 'info' | 'warning' | 'urgent';

export type TimeRange = 'day' | 'week' | 'month' | 'year' | 'custom';
export type TimeseriesMetric =
  | 'eggs'
  | 'total_weight'
  | 'avg_weight'
  | 'good_pct'
  | 'cracked_pct'
  | 'hen_day_pct'
  | 'temperature'
  | 'humidity'
  | 'light_hours';

export type DataTableSource = 'eggs' | 'environment' | 'tray' | 'collections' | 'alerts';

export interface PaginationMeta {
  limit: number;
  offset: number;
  total: number;
}

export interface ApiErrorDetail {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiResponse<T> {
  ok: boolean;
  data?: T;
  page?: PaginationMeta;
  error?: ApiErrorDetail;
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  version?: string;
  serverTimeUtc: string;
  farmName?: string;
}

export interface UserProfile {
  username: string;
  displayName: string;
  role: 'farmer';
}

export interface LoginResponse {
  token: string;
  user: UserProfile;
}

export interface SizeGradeLimits {
  smallMaxG: number;
  mediumMaxG: number;
  largeMaxG: number;
}

export interface ComfortLimits {
  tempMinC: number;
  tempMaxC: number;
  humidityMinPct: number;
  humidityMaxPct: number;
  lightTargetHours: number;
}

export interface FarmSettings {
  farmName: string;
  henCount: number;
  weightUnit: WeightUnit;
  tempUnit: TempUnit;
  language: LanguageCode;
  textSize: TextSizeOption;
  theme: ThemeMode;
  liveUpdates: boolean;
  alertSound: boolean;
  sizeLimits: SizeGradeLimits;
  comfortLimits: ComfortLimits;
}

export interface CoopInfo {
  id: string;
  name: string;
  henCount: number;
  breed: string;
}

export interface DashboardToday {
  dateIso: string;
  eggsToday: number;
  eggsYesterday: number;
  changePctVsYesterday: number;
  avgWeightG: number;
  goodQualityPct: number;
  dirtyCount: number;
  crackedCount: number;
  misshapenCount: number;
  lastCollectionAt: string | null;
  trayCount: number;
  trayCapacity: number;
  trayFillPct: number;
  henCount: number;
  henDayPct: number;
  environment: CoopEnvironment;
  gradeCounts: Record<EggSize, number>;
}

export interface EnvironmentPoint {
  timestamp: string;
  temperatureC: number;
  humidityPct: number;
  lightLux: number;
}

export interface CoopEnvironment {
  timestamp: string;
  temperatureC: number;
  humidityPct: number;
  lightLux: number;
  lightHoursToday: number;
  lightTargetHours: number;
  comfort: CoopComfortState;
}

export interface TimeseriesPoint {
  label: string;
  start: string;
  value: number;
}

export interface TimeseriesSummary {
  total: number;
  average: number;
  bestBucket: string;
  worstBucket: string;
  changePctVsPrevious: number;
}

export interface TimeseriesResponse {
  metric: TimeseriesMetric;
  range: TimeRange;
  bucket: 'hour' | 'day' | 'month';
  unit: string;
  points: TimeseriesPoint[];
  previousPoints: TimeseriesPoint[];
  summary: TimeseriesSummary;
}

export interface QualityBreakdownPoint {
  label: string;
  start: string;
  good: number;
  dirty: number;
  cracked: number;
  misshapen: number;
}

export interface QualityTrendPoint {
  label: string;
  start: string;
  score: number;
  goodPct: number;
}

export interface CollectionWindowPoint {
  hourLabel: string;
  eggCount: number;
  recommended: boolean;
}

export interface CollectionTimesSummary {
  typicalFirstEggTime: string;
  typicalLastEggTime: string;
  peakWindow: string;
  windows: CollectionWindowPoint[];
}

export interface WeightTrendPoint {
  label: string;
  avgWeightG: number;
  minWeightG: number;
  maxWeightG: number;
}

export interface GradeDistributionItem {
  size: EggSize;
  count: number;
  pct: number;
}

export interface EggRecord {
  id: string;
  timestamp: string;
  weightG: number;
  size: EggSize;
  quality: EggQuality;
  qualityScore: number;
  lengthMm: number;
  widthMm: number;
  collectionBatchId: string;
  collectionBatchLabel: string;
  imageUrl: string;
  isValid: boolean;
}

export interface CollectionBatch {
  id: string;
  label: string;
  startedAt: string;
  closedAt: string | null;
  status: 'open' | 'closed';
  eggCount: number;
  totalWeightG: number;
  avgWeightG: number;
  goodPct: number;
}

export interface InsightItem {
  id: string;
  rank: number;
  title: string;
  explanation: string;
  suggestedAction: string;
  metricValue: string;
  category: 'production' | 'quality' | 'coop' | 'collection';
}

export interface AlertItem {
  id: string;
  timestamp: string;
  title: string;
  explanation: string;
  suggestedAction: string;
  severity: AlertSeverity;
  acknowledged: boolean;
  acknowledgedAt: string | null;
  metricBadge: string;
}

export interface DeviceNode {
  id: string;
  name: string;
  kind: 'scale_sensor' | 'camera_node' | 'coop_sensor';
  online: boolean;
  lastSeenAt: string;
  wifiStrengthLabel: 'Strong' | 'Good' | 'Fair' | 'Weak';
  wifiDbm: number;
  firmwareVersion: string;
  canTare: boolean;
}

export interface DataTableResponse {
  source: DataTableSource;
  columns: { key: string; label: string; numeric?: boolean }[];
  rows: Record<string, string | number | boolean>[];
  page: PaginationMeta;
}

export interface EggFilters {
  from?: string;
  to?: string;
  size?: EggSize | 'all';
  quality?: EggQuality | 'all';
  onlyCracked?: boolean;
  minWeightG?: number;
  maxWeightG?: number;
  sort?: 'timestamp' | 'weightG' | 'qualityScore';
  order?: 'asc' | 'desc';
  limit?: number;
  offset?: number;
}

export type StreamEvent =
  | { type: 'egg'; egg: EggRecord; trayCount: number; trayFillPct: number }
  | { type: 'env'; environment: CoopEnvironment }
  | { type: 'tray'; trayCount: number; trayFillPct: number }
  | { type: 'alert'; alert: AlertItem }
  | { type: 'device_status'; device: DeviceNode };

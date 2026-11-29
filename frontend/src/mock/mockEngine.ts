import type {
  AlertItem,
  CollectionBatch,
  CollectionTimesSummary,
  CoopEnvironment,
  CoopInfo,
  DashboardToday,
  DataTableResponse,
  DataTableSource,
  DeviceNode,
  EggFilters,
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
  StreamEvent,
  TimeRange,
  TimeseriesMetric,
  TimeseriesPoint,
  TimeseriesResponse,
  UserProfile,
  WeightTrendPoint,
} from '../types';
import {
  classifyEggSize,
  convertTemp,
  convertWeight,
  formatLocalTime,
  getCoopComfortStatus,
  rowsToCsv,
} from '../utils/calculations';
import { generateEggPhotoDataUrl } from './eggSvg';
import { buildSeedData, INITIAL_COOPS, INITIAL_SETTINGS, type DailyAggregate } from './seedData';

const SETTINGS_STORAGE_KEY = 'egg_monitor_demo_settings_v1';

class MockFarmEngine {
  private dailyHistory: DailyAggregate[];
  private eggs: EggRecord[];
  private envHistory: EnvironmentPoint[];
  private collections: CollectionBatch[];
  private insights: InsightItem[];
  private alerts: AlertItem[];
  private devices: DeviceNode[];
  private settings: FarmSettings;
  private coops: CoopInfo[];
  private nextEggSeq: number;
  private trayCount: number;
  private readonly trayCapacity = 30;
  private listeners = new Set<(ev: StreamEvent) => void>();
  private simTimer: ReturnType<typeof setInterval> | null = null;
  private user: UserProfile = {
    username: 'farmer',
    displayName: 'Farmer',
    role: 'farmer',
  };

  constructor() {
    const seed = buildSeedData(new Date());
    this.dailyHistory = seed.dailyHistory;
    this.eggs = seed.allEggs;
    this.envHistory = seed.envHistoryToday;
    this.collections = seed.collections;
    this.insights = seed.insights;
    this.alerts = seed.alerts;
    this.devices = seed.devices;
    this.nextEggSeq = seed.nextEggSeq;
    this.coops = [...INITIAL_COOPS];
    this.settings = this.loadPersistedSettings();

    const openBatch = this.collections.find((c) => c.status === 'open');
    this.trayCount = Math.min(this.trayCapacity, openBatch ? openBatch.eggCount % (this.trayCapacity + 1) : 14);
    if (this.trayCount === 0 && openBatch && openBatch.eggCount > 0) {
      this.trayCount = 22;
    }
  }

  private loadPersistedSettings(): FarmSettings {
    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        return { ...INITIAL_SETTINGS, ...JSON.parse(raw) };
      }
    } catch {
      // ignore storage failures
    }
    return { ...INITIAL_SETTINGS };
  }

  private persistSettings() {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // ignore storage failures
    }
  }

  private getTodayEggs(): EggRecord[] {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return this.eggs.filter((e) => e.isValid && new Date(e.timestamp).getTime() >= startOfDay);
  }

  private getLatestEnvironment(): CoopEnvironment {
    const last = this.envHistory[this.envHistory.length - 1] ?? {
      timestamp: new Date().toISOString(),
      temperatureC: 19.8,
      humidityPct: 58,
      lightLux: 290,
    };
    const now = new Date();
    const lightHoursToday = Number(Math.min(16, Math.max(0, now.getHours() - 5 + now.getMinutes() / 60)).toFixed(1));
    return {
      timestamp: last.timestamp,
      temperatureC: last.temperatureC,
      humidityPct: last.humidityPct,
      lightLux: last.lightLux,
      lightHoursToday,
      lightTargetHours: this.settings.comfortLimits.lightTargetHours,
      comfort: getCoopComfortStatus(last.temperatureC, last.humidityPct, this.settings.comfortLimits),
    };
  }

  async health(): Promise<HealthResponse> {
    return {
      status: 'ok',
      version: 'demo-1.0',
      serverTimeUtc: new Date().toISOString(),
      farmName: this.settings.farmName,
    };
  }

  async login(username: string, password: string): Promise<LoginResponse> {
    if (!username.trim() || !password.trim()) {
      throw new Error('Please enter both a username and a password to sign in.');
    }
    this.user = {
      username: username.trim(),
      displayName: username.trim(),
      role: 'farmer',
    };
    return {
      token: 'demo-jwt-token',
      user: this.user,
    };
  }

  async me(): Promise<UserProfile> {
    return this.user;
  }

  async getDashboardToday(): Promise<DashboardToday> {
    const todayEggs = this.getTodayEggs();
    const yesterday = this.dailyHistory[this.dailyHistory.length - 1];
    const eggsToday = todayEggs.length;
    const eggsYesterdayFull = yesterday ? yesterday.eggs : 156;
    const effectiveHour = Math.max(new Date().getHours(), 10);
    const paceFraction = effectiveHour >= 17 ? 1 : Math.min(1, Math.max(0.65, (effectiveHour - 4) / 13));
    const eggsYesterdayPace = Math.max(1, Math.round(eggsYesterdayFull * paceFraction));
    const changePctVsYesterday = Number((((eggsToday - eggsYesterdayPace) / eggsYesterdayPace) * 100).toFixed(1));
    const eggsYesterday = eggsYesterdayPace;

    const avgWeightG = eggsToday
      ? Number((todayEggs.reduce((s, e) => s + e.weightG, 0) / eggsToday).toFixed(1))
      : 0;
    const goodCount = todayEggs.filter((e) => e.quality === 'good').length;
    const dirtyCount = todayEggs.filter((e) => e.quality === 'dirty').length;
    const crackedCount = todayEggs.filter((e) => e.quality === 'cracked').length;
    const misshapenCount = todayEggs.filter((e) => e.quality === 'misshapen').length;

    const goodQualityPct = eggsToday ? Math.round((goodCount / eggsToday) * 100) : 100;
    const closedOrLatest = this.collections.find((c) => c.status === 'closed') ?? this.collections[0] ?? null;

    const gradeCounts: Record<EggSize, number> = { small: 0, medium: 0, large: 0, xl: 0 };
    for (const egg of todayEggs) {
      gradeCounts[egg.size]++;
    }

    const henCount = Math.max(1, this.settings.henCount);
    const henDayPct = Number(((eggsToday / henCount) * 100).toFixed(1));
    const trayFillPct = Math.min(100, Math.round((this.trayCount / this.trayCapacity) * 100));

    return {
      dateIso: new Date().toISOString(),
      eggsToday,
      eggsYesterday,
      changePctVsYesterday,
      avgWeightG,
      goodQualityPct,
      dirtyCount,
      crackedCount,
      misshapenCount,
      lastCollectionAt: closedOrLatest ? closedOrLatest.closedAt || closedOrLatest.startedAt : null,
      trayCount: this.trayCount,
      trayCapacity: this.trayCapacity,
      trayFillPct,
      henCount,
      henDayPct,
      environment: this.getLatestEnvironment(),
      gradeCounts,
    };
  }

  private getMetricValueFromDay(day: DailyAggregate, metric: TimeseriesMetric): number {
    switch (metric) {
      case 'eggs':
        return day.eggs;
      case 'total_weight':
        return Number((day.totalWeightG / 1000).toFixed(2));
      case 'avg_weight':
        return day.avgWeightG;
      case 'good_pct':
        return day.eggs ? Math.round((day.goodCount / day.eggs) * 100) : 0;
      case 'cracked_pct':
        return day.eggs ? Number(((day.crackedCount / day.eggs) * 100).toFixed(1)) : 0;
      case 'hen_day_pct':
        return Number(((day.eggs / Math.max(1, this.settings.henCount)) * 100).toFixed(1));
      case 'temperature':
        return day.tempC;
      case 'humidity':
        return day.humidityPct;
      case 'light_hours':
        return day.lightHours;
    }
  }

  private getMetricUnit(metric: TimeseriesMetric): string {
    switch (metric) {
      case 'eggs':
        return 'eggs';
      case 'total_weight':
        return this.settings.weightUnit === 'oz' ? 'lb' : 'kg';
      case 'avg_weight':
        return this.settings.weightUnit;
      case 'good_pct':
      case 'cracked_pct':
      case 'hen_day_pct':
      case 'humidity':
        return '%';
      case 'temperature':
        return `°${this.settings.tempUnit}`;
      case 'light_hours':
        return 'hrs';
    }
  }

  async getTimeseries(params: {
    metric: TimeseriesMetric;
    range: TimeRange;
    from?: string;
    to?: string;
    compare?: boolean;
  }): Promise<TimeseriesResponse> {
    const { metric, range, from, to } = params;
    const now = new Date();
    const todayEggs = this.getTodayEggs();
    const unit = this.getMetricUnit(metric);

    let points: TimeseriesPoint[] = [];
    let previousPoints: TimeseriesPoint[] = [];
    let bucket: 'hour' | 'day' | 'month' = 'day';

    const convertMetric = (val: number): number => {
      if (metric === 'avg_weight' && this.settings.weightUnit === 'oz') {
        return convertWeight(val, 'oz').value;
      }
      if (metric === 'total_weight' && this.settings.weightUnit === 'oz') {
        return Number((val * 2.20462).toFixed(2));
      }
      if (metric === 'temperature' && this.settings.tempUnit === 'F') {
        return convertTemp(val, 'F').value;
      }
      return val;
    };

    if (range === 'day') {
      bucket = 'hour';
      const maxHour = Math.max(now.getHours(), 10);
      for (let h = 5; h <= maxHour; h++) {
        const hourEggs = todayEggs.filter((e) => new Date(e.timestamp).getHours() === h);
        const envPt = this.envHistory.find((p) => new Date(p.timestamp).getHours() === h);
        let rawVal = 0;
        if (metric === 'eggs') rawVal = hourEggs.length;
        else if (metric === 'total_weight')
          rawVal = Number((hourEggs.reduce((s, e) => s + e.weightG, 0) / 1000).toFixed(2));
        else if (metric === 'avg_weight')
          rawVal = hourEggs.length
            ? Number((hourEggs.reduce((s, e) => s + e.weightG, 0) / hourEggs.length).toFixed(1))
            : 58;
        else if (metric === 'good_pct')
          rawVal = hourEggs.length
            ? Math.round((hourEggs.filter((e) => e.quality === 'good').length / hourEggs.length) * 100)
            : 95;
        else if (metric === 'cracked_pct')
          rawVal = hourEggs.length
            ? Number(((hourEggs.filter((e) => e.quality === 'cracked').length / hourEggs.length) * 100).toFixed(1))
            : 2;
        else if (metric === 'hen_day_pct')
          rawVal = Number(((hourEggs.length / Math.max(1, this.settings.henCount)) * 100).toFixed(1));
        else if (metric === 'temperature') rawVal = envPt ? envPt.temperatureC : 19.5;
        else if (metric === 'humidity') rawVal = envPt ? envPt.humidityPct : 58;
        else if (metric === 'light_hours') rawVal = envPt && envPt.lightLux > 20 ? 1 : 0;

        const hourLabel = `${String(h).padStart(2, '0')}:00`;
        const startIso = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, 0, 0).toISOString();
        points.push({ label: hourLabel, start: startIso, value: convertMetric(rawVal) });

        // Previous day synthetic baseline
        const prevRaw =
          metric === 'eggs'
            ? Math.max(0, Math.round(rawVal * 0.94 + ((h % 3) - 1)))
            : metric === 'temperature'
              ? Number((rawVal - 0.8).toFixed(1))
              : Number((rawVal * 0.96).toFixed(1));
        previousPoints.push({ label: hourLabel, start: startIso, value: convertMetric(prevRaw) });
      }
    } else if (range === 'week' || range === 'month' || range === 'custom') {
      bucket = 'day';
      let sliceCount = range === 'week' ? 7 : 30;
      let filtered = this.dailyHistory.slice(-sliceCount);
      if (range === 'custom' && from && to) {
        const fromMs = new Date(from).getTime();
        const toMs = new Date(to).getTime() + 86400000;
        const matched = this.dailyHistory.filter((d) => {
          const ms = new Date(d.dateStr).getTime();
          return ms >= fromMs && ms <= toMs;
        });
        if (matched.length > 0) {
          filtered = matched;
          sliceCount = matched.length;
        }
      }
      const prevSlice = this.dailyHistory.slice(-(sliceCount * 2), -sliceCount);
      points = filtered.map((d) => ({
        label: new Date(d.dateStr + 'T12:00:00').toLocaleDateString([], { month: 'short', day: 'numeric' }),
        start: d.dateIso,
        value: convertMetric(this.getMetricValueFromDay(d, metric)),
      }));
      previousPoints = filtered.map((d, idx) => {
        const prev = prevSlice[idx] ?? d;
        return {
          label: new Date(d.dateStr + 'T12:00:00').toLocaleDateString([], { month: 'short', day: 'numeric' }),
          start: prev.dateIso,
          value: convertMetric(this.getMetricValueFromDay(prev, metric)),
        };
      });
    } else {
      // year = monthly
      bucket = 'month';
      const byMonth = new Map<string, DailyAggregate[]>();
      for (const d of this.dailyHistory) {
        const key = d.dateStr.slice(0, 7);
        const list = byMonth.get(key) ?? [];
        list.push(d);
        byMonth.set(key, list);
      }
      const monthEntries = Array.from(byMonth.entries()).slice(-12);
      points = monthEntries.map(([ym, days]) => {
        const dt = new Date(ym + '-15T12:00:00');
        const label = dt.toLocaleDateString([], { month: 'short' });
        let rawVal = 0;
        if (metric === 'eggs' || metric === 'total_weight') {
          rawVal = days.reduce((s, d) => s + this.getMetricValueFromDay(d, metric), 0);
        } else {
          rawVal = days.reduce((s, d) => s + this.getMetricValueFromDay(d, metric), 0) / days.length;
        }
        return {
          label,
          start: dt.toISOString(),
          value: Number(convertMetric(rawVal).toFixed(1)),
        };
      });
      previousPoints = points.map((p) => ({
        ...p,
        value: Number((p.value * 0.95).toFixed(1)),
      }));
    }

    const total = Number(points.reduce((s, p) => s + p.value, 0).toFixed(1));
    const average = points.length ? Number((total / points.length).toFixed(1)) : 0;
    const sorted = [...points].sort((a, b) => b.value - a.value);
    const bestBucket = sorted[0]?.label ?? '—';
    const worstBucket = sorted[sorted.length - 1]?.label ?? '—';

    const prevTotal = previousPoints.reduce((s, p) => s + p.value, 0);
    const changePctVsPrevious = prevTotal
      ? Number((((total - prevTotal) / prevTotal) * 100).toFixed(1))
      : 0;

    return {
      metric,
      range,
      bucket,
      unit,
      points,
      previousPoints,
      summary: {
        total,
        average,
        bestBucket,
        worstBucket,
        changePctVsPrevious,
      },
    };
  }

  async getQualityBreakdown(range: TimeRange): Promise<QualityBreakdownPoint[]> {
    if (range === 'day') {
      const todayEggs = this.getTodayEggs();
      const maxHour = Math.max(new Date().getHours(), 10);
      const result: QualityBreakdownPoint[] = [];
      for (let h = 5; h <= maxHour; h++) {
        const slice = todayEggs.filter((e) => new Date(e.timestamp).getHours() === h);
        result.push({
          label: `${String(h).padStart(2, '0')}:00`,
          start: new Date(new Date().setHours(h, 0, 0, 0)).toISOString(),
          good: slice.filter((e) => e.quality === 'good').length,
          dirty: slice.filter((e) => e.quality === 'dirty').length,
          cracked: slice.filter((e) => e.quality === 'cracked').length,
          misshapen: slice.filter((e) => e.quality === 'misshapen').length,
        });
      }
      return result;
    }

    if (range === 'year') {
      const byMonth = new Map<string, DailyAggregate[]>();
      for (const d of this.dailyHistory) {
        const key = d.dateStr.slice(0, 7);
        const list = byMonth.get(key) ?? [];
        list.push(d);
        byMonth.set(key, list);
      }
      return Array.from(byMonth.entries())
        .slice(-12)
        .map(([ym, days]) => ({
          label: new Date(ym + '-15T12:00:00').toLocaleDateString([], { month: 'short' }),
          start: ym + '-01T00:00:00Z',
          good: days.reduce((s, d) => s + d.goodCount, 0),
          dirty: days.reduce((s, d) => s + d.dirtyCount, 0),
          cracked: days.reduce((s, d) => s + d.crackedCount, 0),
          misshapen: days.reduce((s, d) => s + d.misshapenCount, 0),
        }));
    }

    const slice = this.dailyHistory.slice(range === 'week' ? -7 : -30);
    return slice.map((d) => ({
      label: new Date(d.dateStr + 'T12:00:00').toLocaleDateString([], { month: 'short', day: 'numeric' }),
      start: d.dateIso,
      good: d.goodCount,
      dirty: d.dirtyCount,
      cracked: d.crackedCount,
      misshapen: d.misshapenCount,
    }));
  }

  async getQualityTrend(range: TimeRange): Promise<QualityTrendPoint[]> {
    const breakdown = await this.getQualityBreakdown(range);
    return breakdown.map((b) => {
      const total = b.good + b.dirty + b.cracked + b.misshapen;
      const goodPct = total ? Math.round((b.good / total) * 100) : 95;
      const score = total
        ? Math.round(((b.good * 96 + b.dirty * 68 + b.misshapen * 70 + b.cracked * 35) / total))
        : 92;
      return {
        label: b.label,
        start: b.start,
        score,
        goodPct,
      };
    });
  }

  async getCollectionTimes(): Promise<CollectionTimesSummary> {
    const windows = [
      { hourLabel: '06:00', eggCount: 10, recommended: false },
      { hourLabel: '07:00', eggCount: 24, recommended: false },
      { hourLabel: '08:00', eggCount: 35, recommended: true },
      { hourLabel: '09:00', eggCount: 33, recommended: true },
      { hourLabel: '10:00', eggCount: 25, recommended: true },
      { hourLabel: '11:00', eggCount: 16, recommended: false },
      { hourLabel: '12:00', eggCount: 10, recommended: true },
      { hourLabel: '13:00', eggCount: 7, recommended: false },
      { hourLabel: '14:00', eggCount: 5, recommended: false },
      { hourLabel: '15:00', eggCount: 4, recommended: false },
      { hourLabel: '16:00', eggCount: 2, recommended: true },
    ];
    return {
      typicalFirstEggTime: '05:48 AM',
      typicalLastEggTime: '04:15 PM',
      peakWindow: '08:30 AM – 10:30 AM',
      windows,
    };
  }

  async getWeightTrend(): Promise<WeightTrendPoint[]> {
    return this.dailyHistory.slice(-14).map((d) => ({
      label: new Date(d.dateStr + 'T12:00:00').toLocaleDateString([], { month: 'short', day: 'numeric' }),
      avgWeightG: d.avgWeightG,
      minWeightG: Number((d.avgWeightG - 8.4).toFixed(1)),
      maxWeightG: Number((d.avgWeightG + 9.2).toFixed(1)),
    }));
  }

  async getGradeDistribution(): Promise<GradeDistributionItem[]> {
    const todayEggs = this.getTodayEggs();
    const total = Math.max(1, todayEggs.length);
    const counts: Record<EggSize, number> = { small: 0, medium: 0, large: 0, xl: 0 };
    for (const e of todayEggs) counts[e.size]++;
    return (['small', 'medium', 'large', 'xl'] as EggSize[]).map((size) => ({
      size,
      count: counts[size],
      pct: Math.round((counts[size] / total) * 100),
    }));
  }

  async getEggs(filters: EggFilters = {}): Promise<{ items: EggRecord[]; page: PaginationMeta }> {
    let list = [...this.eggs];
    if (filters.from) {
      const fromMs = new Date(filters.from).getTime();
      list = list.filter((e) => new Date(e.timestamp).getTime() >= fromMs);
    }
    if (filters.to) {
      const toMs = new Date(filters.to).getTime() + 86400000;
      list = list.filter((e) => new Date(e.timestamp).getTime() <= toMs);
    }
    if (filters.size && filters.size !== 'all') {
      list = list.filter((e) => e.size === filters.size);
    }
    if (filters.onlyCracked) {
      list = list.filter((e) => e.quality === 'cracked');
    } else if (filters.quality && filters.quality !== 'all') {
      list = list.filter((e) => e.quality === filters.quality);
    }
    if (filters.minWeightG !== undefined) {
      list = list.filter((e) => e.weightG >= filters.minWeightG!);
    }
    if (filters.maxWeightG !== undefined) {
      list = list.filter((e) => e.weightG <= filters.maxWeightG!);
    }

    const sortKey = filters.sort ?? 'timestamp';
    const order = filters.order ?? 'desc';
    list.sort((a, b) => {
      const av = sortKey === 'timestamp' ? new Date(a.timestamp).getTime() : a[sortKey];
      const bv = sortKey === 'timestamp' ? new Date(b.timestamp).getTime() : b[sortKey];
      return order === 'asc' ? av - bv : bv - av;
    });

    const total = list.length;
    const offset = filters.offset ?? 0;
    const limit = filters.limit ?? 20;
    return {
      items: list.slice(offset, offset + limit),
      page: { limit, offset, total },
    };
  }

  async markEggInvalid(eggId: string): Promise<EggRecord> {
    const found = this.eggs.find((e) => e.id === eggId);
    if (!found) throw new Error('Egg record not found.');
    found.isValid = false;
    return { ...found };
  }

  async getDataTable(params: {
    source: DataTableSource;
    range?: TimeRange;
    sort?: string;
    order?: 'asc' | 'desc';
    limit?: number;
    offset?: number;
  }): Promise<DataTableResponse> {
    const limit = params.limit ?? 10;
    const offset = params.offset ?? 0;
    let columns: { key: string; label: string; numeric?: boolean }[] = [];
    let rows: Record<string, string | number | boolean>[] = [];

    if (params.source === 'eggs') {
      columns = [
        { key: 'time', label: 'Time' },
        { key: 'weight', label: `Weight (${this.settings.weightUnit})`, numeric: true },
        { key: 'size', label: 'Size' },
        { key: 'quality', label: 'Quality' },
        { key: 'batch', label: 'Collection' },
      ];
      rows = this.eggs.slice(0, 60).map((e) => ({
        time: formatLocalTime(e.timestamp),
        weight: convertWeight(e.weightG, this.settings.weightUnit).value,
        size: e.size.toUpperCase(),
        quality: e.quality,
        batch: e.collectionBatchLabel,
      }));
    } else if (params.source === 'environment') {
      columns = [
        { key: 'time', label: 'Time' },
        { key: 'temp', label: `Temperature (°${this.settings.tempUnit})`, numeric: true },
        { key: 'humidity', label: 'Humidity (%)', numeric: true },
        { key: 'light', label: 'Light (lux)', numeric: true },
      ];
      rows = [...this.envHistory].reverse().map((p) => ({
        time: formatLocalTime(p.timestamp),
        temp: convertTemp(p.temperatureC, this.settings.tempUnit).value,
        humidity: p.humidityPct,
        light: p.lightLux,
      }));
    } else if (params.source === 'tray') {
      columns = [
        { key: 'cup', label: 'Tray cup', numeric: true },
        { key: 'status', label: 'Status' },
        { key: 'weight', label: `Egg weight (${this.settings.weightUnit})`, numeric: true },
      ];
      const latestEggs = this.getTodayEggs().slice(0, this.trayCount);
      rows = Array.from({ length: this.trayCapacity }, (_, idx) => {
        const egg = latestEggs[idx];
        return {
          cup: idx + 1,
          status: idx < this.trayCount ? 'Filled' : 'Empty',
          weight: egg ? convertWeight(egg.weightG, this.settings.weightUnit).value : 0,
        };
      });
    } else if (params.source === 'collections') {
      columns = [
        { key: 'batch', label: 'Batch' },
        { key: 'eggs', label: 'Eggs', numeric: true },
        { key: 'avgWeight', label: `Avg weight (${this.settings.weightUnit})`, numeric: true },
        { key: 'status', label: 'Status' },
      ];
      rows = this.collections.map((c) => ({
        batch: c.label,
        eggs: c.eggCount,
        avgWeight: convertWeight(c.avgWeightG, this.settings.weightUnit).value,
        status: c.status === 'open' ? 'Open' : 'Closed',
      }));
    } else {
      columns = [
        { key: 'time', label: 'Time' },
        { key: 'title', label: 'Alert' },
        { key: 'severity', label: 'Priority' },
        { key: 'status', label: 'Status' },
      ];
      rows = this.alerts.map((a) => ({
        time: formatLocalTime(a.timestamp),
        title: a.title,
        severity: a.severity,
        status: a.acknowledged ? 'Done' : 'Open',
      }));
    }

    if (params.sort && columns.some((c) => c.key === params.sort)) {
      const key = params.sort;
      const dir = params.order === 'asc' ? 1 : -1;
      rows.sort((a, b) => {
        const av = a[key];
        const bv = b[key];
        if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
        return String(av).localeCompare(String(bv)) * dir;
      });
    }

    return {
      source: params.source,
      columns,
      rows: rows.slice(offset, offset + limit),
      page: { limit, offset, total: rows.length },
    };
  }

  async exportSourceCsv(source: DataTableSource): Promise<string> {
    const full = await this.getDataTable({ source, limit: 500, offset: 0 });
    const headers = full.columns.map((c) => c.label);
    const body = full.rows.map((r) => full.columns.map((c) => r[c.key]));
    return rowsToCsv(headers, body);
  }

  async getCollections(): Promise<CollectionBatch[]> {
    return [...this.collections];
  }

  async startCollection(): Promise<CollectionBatch> {
    // Close any open one first
    for (const c of this.collections) {
      if (c.status === 'open') {
        c.status = 'closed';
        c.closedAt = new Date().toISOString();
      }
    }
    const now = new Date();
    const newBatch: CollectionBatch = {
      id: `batch-${now.getTime()}`,
      label: `Collection ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
      startedAt: now.toISOString(),
      closedAt: null,
      status: 'open',
      eggCount: 0,
      totalWeightG: 0,
      avgWeightG: 0,
      goodPct: 100,
    };
    this.collections.unshift(newBatch);
    this.trayCount = 0;
    this.emit({ type: 'tray', trayCount: 0, trayFillPct: 0 });
    return newBatch;
  }

  async closeCollection(id: string): Promise<CollectionBatch> {
    const found = this.collections.find((c) => c.id === id);
    if (!found) throw new Error('Collection batch not found.');
    found.status = 'closed';
    found.closedAt = new Date().toISOString();
    this.trayCount = 0;
    this.emit({ type: 'tray', trayCount: 0, trayFillPct: 0 });
    return { ...found };
  }

  async getEnvironmentLatest(): Promise<CoopEnvironment> {
    return this.getLatestEnvironment();
  }

  async getEnvironmentHistory(range: TimeRange): Promise<EnvironmentPoint[]> {
    if (range === 'day') return [...this.envHistory];
    const slice = this.dailyHistory.slice(range === 'week' ? -7 : range === 'month' ? -30 : -365);
    return slice.map((d) => ({
      timestamp: d.dateIso,
      temperatureC: d.tempC,
      humidityPct: d.humidityPct,
      lightLux: Math.round(d.lightHours * 22),
    }));
  }

  async getInsights(): Promise<InsightItem[]> {
    return [...this.insights];
  }

  async getAlerts(): Promise<AlertItem[]> {
    return [...this.alerts];
  }

  async ackAlert(id: string, acknowledged = true): Promise<AlertItem> {
    const found = this.alerts.find((a) => a.id === id);
    if (!found) throw new Error('Alert not found.');
    found.acknowledged = acknowledged;
    found.acknowledgedAt = acknowledged ? new Date().toISOString() : null;
    return { ...found };
  }

  async getSettings(): Promise<FarmSettings> {
    return { ...this.settings };
  }

  async updateSettings(patch: Partial<FarmSettings>): Promise<FarmSettings> {
    this.settings = {
      ...this.settings,
      ...patch,
      sizeLimits: { ...this.settings.sizeLimits, ...(patch.sizeLimits ?? {}) },
      comfortLimits: { ...this.settings.comfortLimits, ...(patch.comfortLimits ?? {}) },
    };
    if (patch.henCount !== undefined && this.coops[0]) {
      this.coops[0].henCount = patch.henCount;
    }
    this.persistSettings();
    return { ...this.settings };
  }

  async getCoops(): Promise<CoopInfo[]> {
    return [...this.coops];
  }

  async updateCoop(id: string, patch: Partial<CoopInfo>): Promise<CoopInfo> {
    const found = this.coops.find((c) => c.id === id);
    if (!found) throw new Error('Coop not found.');
    Object.assign(found, patch);
    if (patch.henCount !== undefined) {
      this.settings.henCount = patch.henCount;
      this.persistSettings();
    }
    return { ...found };
  }

  async getDevices(): Promise<DeviceNode[]> {
    return [...this.devices];
  }

  async tareDevice(id: string): Promise<{ ok: boolean; device: DeviceNode }> {
    const found = this.devices.find((d) => d.id === id);
    if (!found) throw new Error('Device not found.');
    found.lastSeenAt = new Date().toISOString();
    return { ok: true, device: { ...found } };
  }

  subscribe(listener: (ev: StreamEvent) => void): () => void {
    this.listeners.add(listener);
    if (!this.simTimer) {
      this.simTimer = setInterval(() => this.simulateLiveTick(), 7000);
    }
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0 && this.simTimer) {
        clearInterval(this.simTimer);
        this.simTimer = null;
      }
    };
  }

  private emit(ev: StreamEvent) {
    for (const cb of this.listeners) {
      cb(ev);
    }
  }

  private simulateLiveTick() {
    if (!this.settings.liveUpdates) return;

    const now = new Date();
    const weightG = Number((55.5 + Math.random() * 11).toFixed(1));
    const size = classifyEggSize(weightG, this.settings.sizeLimits);
    const roll = Math.random();
    const quality: EggQuality = roll < 0.03 ? 'cracked' : roll < 0.08 ? 'dirty' : 'good';
    const qualityScore = quality === 'good' ? Math.round(90 + Math.random() * 9) : quality === 'cracked' ? 42 : 68;

    let openBatch = this.collections.find((c) => c.status === 'open');
    if (!openBatch) {
      openBatch = this.collections[0];
    }

    const newEgg: EggRecord = {
      id: `egg-live-${this.nextEggSeq++}`,
      timestamp: now.toISOString(),
      weightG,
      size,
      quality,
      qualityScore,
      lengthMm: Number((55.5 + (weightG - 56) * 0.27).toFixed(1)),
      widthMm: Number((42.6 + (weightG - 56) * 0.17).toFixed(1)),
      collectionBatchId: openBatch ? openBatch.id : 'batch-today-2',
      collectionBatchLabel: openBatch ? openBatch.label : 'Midday Collection',
      imageUrl: generateEggPhotoDataUrl(quality, size, this.nextEggSeq),
      isValid: true,
    };

    this.eggs.unshift(newEgg);
    if (openBatch && openBatch.status === 'open') {
      openBatch.eggCount += 1;
      openBatch.totalWeightG = Math.round(openBatch.totalWeightG + weightG);
      openBatch.avgWeightG = Number((openBatch.totalWeightG / openBatch.eggCount).toFixed(1));
    }

    this.trayCount = this.trayCount >= this.trayCapacity ? 1 : this.trayCount + 1;
    const trayFillPct = Math.round((this.trayCount / this.trayCapacity) * 100);

    // Slightly nudge latest env reading
    const prevEnv = this.envHistory[this.envHistory.length - 1];
    if (prevEnv) {
      const nextTemp = Number((prevEnv.temperatureC + (Math.random() - 0.5) * 0.2).toFixed(1));
      const nextHumidity = Math.max(40, Math.min(82, Math.round(prevEnv.humidityPct + (Math.random() - 0.5) * 2)));
      prevEnv.temperatureC = nextTemp;
      prevEnv.humidityPct = nextHumidity;
      prevEnv.timestamp = now.toISOString();
    }

    for (const dev of this.devices) {
      dev.lastSeenAt = now.toISOString();
    }

    this.emit({
      type: 'egg',
      egg: newEgg,
      trayCount: this.trayCount,
      trayFillPct,
    });
  }
}

export const mockEngine = new MockFarmEngine();

import { mockEngine } from '../mock/mockEngine';
import type {
  AlertItem,
  ApiResponse,
  CollectionBatch,
  CollectionTimesSummary,
  CoopEnvironment,
  CoopInfo,
  DashboardToday,
  DataTableResponse,
  DataTableSource,
  DeviceNode,
  EggFilters,
  EggRecord,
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
  TimeseriesResponse,
  UserProfile,
  WeightTrendPoint,
} from '../types';
import {
  adaptAlerts,
  adaptCollectionBatch,
  adaptCollectionTimes,
  adaptCoops,
  adaptDashboardToday,
  adaptDataTable,
  adaptDevices,
  adaptEgg,
  adaptEnvironment,
  adaptEnvironmentHistory,
  adaptGradeDistribution,
  adaptHealth,
  adaptInsights,
  adaptLogin,
  adaptPagination,
  adaptQualityBreakdown,
  adaptQualityTrend,
  adaptSettings,
  adaptTimeseries,
  adaptUser,
  adaptWeightTrend,
} from './adapters';
import { getAuthToken, getRuntimeConfig, setAuthToken } from './runtimeConfig';

const CACHE_PREFIX = 'egg_monitor_cache_v1_';
const LAST_UPDATED_KEY = 'egg_monitor_last_updated_iso';

let unauthorizedHandler: (() => void) | null = null;

export function onUnauthorized(handler: () => void) {
  unauthorizedHandler = handler;
}

function saveOfflineCache<T>(key: string, data: T) {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(data));
    localStorage.setItem(LAST_UPDATED_KEY, new Date().toISOString());
  } catch {
    // ignore quota errors
  }
}

function readOfflineCache<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function getLastUpdatedIso(): string | null {
  try {
    return localStorage.getItem(LAST_UPDATED_KEY);
  } catch {
    return null;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  opts: { skipAuth?: boolean; cacheKey?: string } = {}
): Promise<{ data: T; page?: PaginationMeta }> {
  const { baseUrl } = getRuntimeConfig();
  const url = `${baseUrl.replace(/\/+$/, '')}${path}`;
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (!opts.skipAuth) {
    const token = getAuthToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  try {
    const res = await fetch(url, { ...options, headers });
    if (res.status === 401 && !opts.skipAuth) {
      setAuthToken(null, false);
      unauthorizedHandler?.();
      throw new Error('Your session expired. Please sign in again.');
    }

    const json = (await res.json()) as ApiResponse<T>;
    if (!res.ok || !json.ok) {
      const msg = json?.error?.message || `Request failed (${res.status})`;
      throw new Error(msg);
    }

    if (opts.cacheKey && json.data !== undefined) {
      saveOfflineCache(opts.cacheKey, json.data);
    }
    return { data: json.data as T, page: json.page };
  } catch (err) {
    if (opts.cacheKey && (typeof navigator === 'undefined' || !navigator.onLine)) {
      const cached = readOfflineCache<T>(opts.cacheKey);
      if (cached !== null) {
        return { data: cached };
      }
    }
    throw err;
  }
}

export const farmApi = {
  async testHealth(overrideBaseUrl?: string): Promise<HealthResponse> {
    const { baseUrl, mockMode } = getRuntimeConfig();
    if (mockMode && !overrideBaseUrl) {
      return mockEngine.health();
    }
    const target = (overrideBaseUrl || baseUrl).replace(/\/+$/, '') + '/health';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(target, { signal: controller.signal });
      const json = (await res.json()) as ApiResponse<any>;
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message || 'Health check failed');
      }
      return adaptHealth(json.data ?? {});
    } finally {
      clearTimeout(timer);
    }
  },

  async login(username: string, password: string, rememberMe: boolean): Promise<LoginResponse> {
    const { mockMode } = getRuntimeConfig();
    if (mockMode) {
      const res = await mockEngine.login(username, password);
      setAuthToken(res.token, rememberMe);
      return res;
    }
    const { data } = await request<any>(
      '/auth/login',
      { method: 'POST', body: JSON.stringify({ username, password }) },
      { skipAuth: true }
    );
    const adapted = adaptLogin(data);
    setAuthToken(adapted.token, rememberMe);
    return adapted;
  },

  async me(): Promise<UserProfile> {
    const { mockMode } = getRuntimeConfig();
    if (mockMode) return mockEngine.me();
    const { data } = await request<any>('/auth/me', {}, { cacheKey: 'me' });
    return adaptUser(data);
  },

  async getDashboardToday(): Promise<DashboardToday> {
    const { mockMode } = getRuntimeConfig();
    if (mockMode) {
      const res = await mockEngine.getDashboardToday();
      saveOfflineCache('dashboard_today', res);
      return res;
    }
    const { data } = await request<any>('/dashboard/today', {}, { cacheKey: 'dashboard_today' });
    return adaptDashboardToday(data);
  },

  async getTimeseries(params: {
    metric: TimeseriesMetric;
    range: TimeRange;
    from?: string;
    to?: string;
    compare?: boolean;
  }): Promise<TimeseriesResponse> {
    const { mockMode } = getRuntimeConfig();
    const cacheKey = `ts_${params.metric}_${params.range}`;
    if (mockMode) {
      const res = await mockEngine.getTimeseries(params);
      saveOfflineCache(cacheKey, res);
      return res;
    }
    const qs = new URLSearchParams({
      metric: params.metric,
      range: params.range,
      compare: params.compare ? 'true' : 'false',
    });
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    const { data } = await request<any>(`/analytics/timeseries?${qs.toString()}`, {}, { cacheKey });
    return adaptTimeseries(data, params.metric, params.range);
  },

  async getQualityBreakdown(range: TimeRange): Promise<QualityBreakdownPoint[]> {
    const { mockMode } = getRuntimeConfig();
    if (mockMode) return mockEngine.getQualityBreakdown(range);
    const { data } = await request<any[]>(`/analytics/quality-breakdown?range=${range}`, {}, { cacheKey: `qb_${range}` });
    return adaptQualityBreakdown(data);
  },

  async getQualityTrend(range: TimeRange): Promise<QualityTrendPoint[]> {
    const { mockMode } = getRuntimeConfig();
    if (mockMode) return mockEngine.getQualityTrend(range);
    const { data } = await request<any[]>(`/analytics/quality-trend?range=${range}`, {}, { cacheKey: `qt_${range}` });
    return adaptQualityTrend(data);
  },

  async getCollectionTimes(range: TimeRange = 'month'): Promise<CollectionTimesSummary> {
    const { mockMode } = getRuntimeConfig();
    if (mockMode) return mockEngine.getCollectionTimes();
    const { data } = await request<any>(`/analytics/collection-times?range=${range}`, {}, { cacheKey: 'col_times' });
    return adaptCollectionTimes(data);
  },

  async getWeightTrend(): Promise<WeightTrendPoint[]> {
    const { mockMode } = getRuntimeConfig();
    if (mockMode) return mockEngine.getWeightTrend();
    const { data } = await request<any[]>('/analytics/weight-trend', {}, { cacheKey: 'weight_trend' });
    return adaptWeightTrend(data);
  },

  async getGradeDistribution(): Promise<GradeDistributionItem[]> {
    const { mockMode } = getRuntimeConfig();
    if (mockMode) return mockEngine.getGradeDistribution();
    const { data } = await request<any[]>('/analytics/grade-distribution', {}, { cacheKey: 'grade_dist' });
    return adaptGradeDistribution(data);
  },

  async getEggs(filters: EggFilters = {}): Promise<{ items: EggRecord[]; page: PaginationMeta }> {
    const { mockMode } = getRuntimeConfig();
    if (mockMode) {
      const res = await mockEngine.getEggs(filters);
      saveOfflineCache('eggs_latest', res);
      return res;
    }
    const qs = new URLSearchParams();
    if (filters.from) qs.set('from', filters.from);
    if (filters.to) qs.set('to', filters.to);
    if (filters.size && filters.size !== 'all') qs.set('grade', filters.size);
    if (filters.onlyCracked) qs.set('quality', 'cracked');
    else if (filters.quality && filters.quality !== 'all') qs.set('quality', filters.quality);
    if (filters.sort) qs.set('sort', filters.sort);
    if (filters.order) qs.set('order', filters.order);
    if (filters.limit !== undefined) qs.set('limit', String(filters.limit));
    if (filters.offset !== undefined) qs.set('offset', String(filters.offset));

    const { data, page } = await request<any[]>(`/eggs?${qs.toString()}`, {}, { cacheKey: 'eggs_latest' });
    const items = (Array.isArray(data) ? data : []).map((r, i) => adaptEgg(r, i + 1));
    return { items, page: adaptPagination(page, items.length) };
  },

  async markEggInvalid(id: string): Promise<EggRecord> {
    const { mockMode } = getRuntimeConfig();
    if (mockMode) return mockEngine.markEggInvalid(id);
    const { data } = await request<any>(`/eggs/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_valid: false }),
    });
    return adaptEgg(data);
  },

  async getDataTable(params: {
    source: DataTableSource;
    range?: TimeRange;
    sort?: string;
    order?: 'asc' | 'desc';
    limit?: number;
    offset?: number;
  }): Promise<DataTableResponse> {
    const { mockMode } = getRuntimeConfig();
    if (mockMode) return mockEngine.getDataTable(params);
    const qs = new URLSearchParams({ source: params.source });
    if (params.range) qs.set('range', params.range);
    if (params.sort) qs.set('sort', params.sort);
    if (params.order) qs.set('order', params.order);
    if (params.limit !== undefined) qs.set('limit', String(params.limit));
    if (params.offset !== undefined) qs.set('offset', String(params.offset));
    const { data, page } = await request<any>(`/data/table?${qs.toString()}`);
    return adaptDataTable(data, page);
  },

  async exportCsv(source: DataTableSource): Promise<string> {
    const { mockMode, baseUrl } = getRuntimeConfig();
    if (mockMode) return mockEngine.exportSourceCsv(source);
    const token = getAuthToken();
    const res = await fetch(`${baseUrl.replace(/\/+$/, '')}/export/${source}.csv`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('Could not export CSV from server.');
    return res.text();
  },

  async getCollections(): Promise<CollectionBatch[]> {
    const { mockMode } = getRuntimeConfig();
    if (mockMode) return mockEngine.getCollections();
    const { data } = await request<any[]>('/collections', {}, { cacheKey: 'collections' });
    return (Array.isArray(data) ? data : []).map(adaptCollectionBatch);
  },

  async startCollection(): Promise<CollectionBatch> {
    const { mockMode } = getRuntimeConfig();
    if (mockMode) return mockEngine.startCollection();
    const { data } = await request<any>('/collections/start', { method: 'POST' });
    return adaptCollectionBatch(data);
  },

  async closeCollection(id: string): Promise<CollectionBatch> {
    const { mockMode } = getRuntimeConfig();
    if (mockMode) return mockEngine.closeCollection(id);
    const { data } = await request<any>(`/collections/${id}/close`, { method: 'POST' });
    return adaptCollectionBatch(data);
  },

  async getEnvironmentLatest(): Promise<CoopEnvironment> {
    const { mockMode } = getRuntimeConfig();
    if (mockMode) return mockEngine.getEnvironmentLatest();
    const { data } = await request<any>('/environment/latest', {}, { cacheKey: 'env_latest' });
    return adaptEnvironment(data ?? {});
  },

  async getEnvironmentHistory(range: TimeRange): Promise<EnvironmentPoint[]> {
    const { mockMode } = getRuntimeConfig();
    if (mockMode) return mockEngine.getEnvironmentHistory(range);
    const { data } = await request<any[]>(`/environment/history?range=${range}`, {}, { cacheKey: `env_hist_${range}` });
    return adaptEnvironmentHistory(data);
  },

  async getInsights(): Promise<InsightItem[]> {
    const { mockMode } = getRuntimeConfig();
    if (mockMode) return mockEngine.getInsights();
    const { data } = await request<any[]>('/insights', {}, { cacheKey: 'insights' });
    return adaptInsights(data);
  },

  async getAlerts(): Promise<AlertItem[]> {
    const { mockMode } = getRuntimeConfig();
    if (mockMode) return mockEngine.getAlerts();
    const { data } = await request<any[]>('/alerts', {}, { cacheKey: 'alerts' });
    return adaptAlerts(data);
  },

  async ackAlert(id: string, acknowledged = true): Promise<AlertItem> {
    const { mockMode } = getRuntimeConfig();
    if (mockMode) return mockEngine.ackAlert(id, acknowledged);
    const { data } = await request<any>(`/alerts/${id}/ack`, {
      method: 'POST',
      body: JSON.stringify({ acknowledged }),
    });
    return adaptAlerts([data])[0];
  },

  async getSettings(): Promise<FarmSettings> {
    const { mockMode } = getRuntimeConfig();
    if (mockMode) return mockEngine.getSettings();
    const { data } = await request<any>('/settings', {}, { cacheKey: 'settings' });
    return adaptSettings(data);
  },

  async updateSettings(patch: Partial<FarmSettings>): Promise<FarmSettings> {
    const { mockMode } = getRuntimeConfig();
    if (mockMode) return mockEngine.updateSettings(patch);
    const { data } = await request<any>('/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return adaptSettings(data);
  },

  async getCoops(): Promise<CoopInfo[]> {
    const { mockMode } = getRuntimeConfig();
    if (mockMode) return mockEngine.getCoops();
    const { data } = await request<any[]>('/coops', {}, { cacheKey: 'coops' });
    return adaptCoops(data);
  },

  async updateCoop(id: string, patch: Partial<CoopInfo>): Promise<CoopInfo> {
    const { mockMode } = getRuntimeConfig();
    if (mockMode) return mockEngine.updateCoop(id, patch);
    const { data } = await request<any>(`/coops/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return adaptCoops([data])[0];
  },

  async getDevices(): Promise<DeviceNode[]> {
    const { mockMode } = getRuntimeConfig();
    if (mockMode) return mockEngine.getDevices();
    const { data } = await request<any[]>('/devices', {}, { cacheKey: 'devices' });
    return adaptDevices(data);
  },

  async tareDevice(id: string): Promise<{ ok: boolean; device: DeviceNode }> {
    const { mockMode } = getRuntimeConfig();
    if (mockMode) return mockEngine.tareDevice(id);
    const { data } = await request<any>(`/devices/${id}/tare`, { method: 'POST' });
    return { ok: true, device: adaptDevices([data.device ?? data])[0] };
  },

  subscribeLiveStream(
    onEvent: (ev: StreamEvent) => void,
    onStatusChange: (status: 'live' | 'polling' | 'offline') => void
  ): () => void {
    const { mockMode, baseUrl } = getRuntimeConfig();
    if (mockMode) {
      onStatusChange('live');
      return mockEngine.subscribe(onEvent);
    }

    let closed = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let es: EventSource | null = null;

    const startPolling = () => {
      if (closed || pollTimer) return;
      onStatusChange('polling');
      pollTimer = setInterval(async () => {
        try {
          const dash = await farmApi.getDashboardToday();
          onEvent({ type: 'tray', trayCount: dash.trayCount, trayFillPct: dash.trayFillPct });
          onEvent({ type: 'env', environment: dash.environment });
        } catch {
          onStatusChange(navigator.onLine ? 'polling' : 'offline');
        }
      }, 30000);
    };

    try {
      const token = getAuthToken();
      const streamUrl = `${baseUrl.replace(/\/+$/, '')}/stream${token ? `?token=${encodeURIComponent(token)}` : ''}`;
      es = new EventSource(streamUrl);
      es.onopen = () => {
        if (pollTimer) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
        onStatusChange('live');
      };
      es.onmessage = (msg) => {
        try {
          const parsed = JSON.parse(msg.data);
          if (parsed?.type) onEvent(parsed as StreamEvent);
        } catch {
          // ignore malformed event
        }
      };
      es.onerror = () => {
        es?.close();
        es = null;
        startPolling();
      };
    } catch {
      startPolling();
    }

    return () => {
      closed = true;
      es?.close();
      if (pollTimer) clearInterval(pollTimer);
    };
  },
};

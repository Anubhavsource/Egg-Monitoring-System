import { BASE_URL, MOCK_MODE } from '../config';

const STORAGE_BASE_URL = 'egg_monitor_api_base_url';
const STORAGE_MOCK_MODE = 'egg_monitor_mock_mode';
const STORAGE_TOKEN = 'egg_monitor_auth_token';
const STORAGE_REMEMBER = 'egg_monitor_remember_me';

let inMemoryToken: string | null = null;

export interface RuntimeServerConfig {
  baseUrl: string;
  mockMode: boolean;
}

export function getRuntimeConfig(): RuntimeServerConfig {
  let storedUrl: string | null = null;
  let storedMock: string | null = null;

  try {
    storedUrl = localStorage.getItem(STORAGE_BASE_URL);
    storedMock = localStorage.getItem(STORAGE_MOCK_MODE);
  } catch {
    // ignore storage read errors
  }

  const envUrl = import.meta.env?.VITE_API_BASE_URL as string | undefined;
  const envMock = import.meta.env?.VITE_MOCK_MODE as string | undefined;

  const baseUrl =
    storedUrl && storedUrl.trim()
      ? storedUrl.trim()
      : envUrl && envUrl.trim()
        ? envUrl.trim()
        : BASE_URL;

  let mockMode = MOCK_MODE;
  if (storedMock === 'true' || storedMock === 'false') {
    mockMode = storedMock === 'true';
  } else if (envMock === 'true' || envMock === 'false') {
    mockMode = envMock === 'true';
  }

  return { baseUrl, mockMode };
}

export function saveRuntimeConfig(baseUrl: string, mockMode: boolean): void {
  try {
    localStorage.setItem(STORAGE_BASE_URL, baseUrl);
    localStorage.setItem(STORAGE_MOCK_MODE, String(mockMode));
  } catch {
    // ignore storage errors
  }
}

export function getAuthToken(): string | null {
  if (inMemoryToken) return inMemoryToken;
  try {
    const saved = localStorage.getItem(STORAGE_TOKEN);
    if (saved) {
      inMemoryToken = saved;
      return saved;
    }
  } catch {
    // ignore
  }
  return null;
}

export function setAuthToken(token: string | null, rememberMe: boolean): void {
  inMemoryToken = token;
  try {
    if (token && rememberMe) {
      localStorage.setItem(STORAGE_TOKEN, token);
      localStorage.setItem(STORAGE_REMEMBER, 'true');
    } else {
      localStorage.removeItem(STORAGE_TOKEN);
      if (!token) {
        localStorage.removeItem(STORAGE_REMEMBER);
      } else {
        localStorage.setItem(STORAGE_REMEMBER, 'false');
      }
    }
  } catch {
    // ignore
  }
}

export function getRememberMePreference(): boolean {
  try {
    return localStorage.getItem(STORAGE_REMEMBER) === 'true';
  } catch {
    return false;
  }
}

/**
 * Single configuration file for all farm dashboard defaults.
 * Change these values here, or override server settings at runtime on the Settings screen.
 */

/** Display name of the application shown in page titles and headers. */
export const APP_NAME = 'Egg Monitor';

/** Default name of your farm shown on login, headers, and exports. */
export const FARM_NAME = 'My Farm';

/**
 * Default backend API base URL (must include /api/v1).
 * Overridden at runtime by Settings -> Connect to your farm server,
 * or by VITE_API_BASE_URL in .env.
 */
export const BASE_URL = '/api/v1';

/**
 * Whether to run with local demo data by default (no backend required).
 * Overridden at runtime by Settings -> Connect to your farm server,
 * or by VITE_MOCK_MODE in .env.
 */
export const MOCK_MODE = false;

/** Default UI language code ('en' | 'es'). */
export const DEFAULT_LANGUAGE: 'en' | 'es' = 'en';

/**
 * Social and support links used in the Login footer and Settings -> Help and Contact.
 * Replace these defaults with your own farm or project links if needed.
 */
export const SOCIAL_LINKS = {
  instagram: 'https://www.instagram.com/',
  twitter: 'https://twitter.com/',
  github: 'https://github.com/',
  discord: 'https://discord.com/',
} as const;

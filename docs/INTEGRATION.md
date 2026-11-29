# Frontend integration notes

## Frontend implementation

The supplied React + TypeScript + Vite dashboard is in `frontend/`. Its API client is configured for live backend mode by default, signs in through `/auth/login`, stores the JWT for authenticated API calls, loads data from `/api/v1`, and opens the API's token-authenticated SSE stream for live refresh. Production builds use the same-origin `/api/v1` base URL and are served by FastAPI from `frontend/dist`.

The supplied sections cover overview and live production charts, egg records, quality analytics, coop conditions, collection management and tables, alert acknowledgement, device status and scale tare, and saved farm preferences. The interface also supports Spanish, offline cached reads, installable PWA behavior, and narrow screens. Build it with `python tasks.py build-frontend`; use `npm run dev` from `frontend/` for frontend development while the API runs on port 8000. Demo mode remains available as an explicit option in the server settings.

## Endpoint changes

| Endpoint | Change | Reason |
|---|---|---|
| `/health`, `/api/v1/health` | Farm-aware camelCase status and server time | Connection test and dashboard contract |
| `/auth/login`, `/auth/me` | 30-day JWT, camelCase farmer profile | Dashboard sign-in/session |
| `/dashboard/today` | Farm-local totals, unit-aware readings, tray count/fill, comfort, grades | Home cards |
| `/analytics/timeseries` | Frontend metric aliases, farm-local buckets, comparison overlay and unit conversion | Main chart |
| `/analytics/quality-breakdown`, `/quality-trend`, `/collection-times`, `/weight-trend`, `/grade-distribution` | Added chart and collection series | Quality, coop and collection pages |
| `/eggs`, `/eggs/{id}`, `/eggs/{id}/image` | Display-ready EggRecord, filters, invalidation, signed one-hour image URLs | Egg list/detail without image auth headers |
| `/data/table`, `/export/{source}.csv` | Five display-ready sources and CSV | Records tables and export |
| `/collections` and collection actions | Friendly labels, repeat-safe start, shared close behavior | Collection page and device button |
| `/environment/latest`, `/environment/history` | Unit-aware camelCase readings and bounded history | Coop screen |
| `/alerts`, `/insights` | Display-ready records, acknowledgement toggle, Spanish alert text | Alert and insight cards |
| `/settings`, `/coops` | Persisted UI/farm preferences and hen-count synchronization | Settings screen |
| `/devices`, `/devices/{id}/tare` | Scale/camera/coop-sensor projections and one-shot tare flag | Devices screen |
| `/stream` | JWT via query or header; unnamed `data:` messages with camelCase event shapes | Browser EventSource |

## Known limits

The frontend type-checks and production-builds against the API contract. Physical sensor/camera behavior still depends on correctly wired hardware, Wi-Fi credentials, device API keys, and flashed firmware; the dashboard receives those readings through the backend and database.

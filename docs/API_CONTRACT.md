# API contract (prototype)

Base URL: `http://SERVER_IP:8000`; API prefix `/api/v1`. JSON responses use `{"ok":true,"data":...}`; failures use `{"ok":false,"error":{"code":"...","message":"...","details":[]}}`. Device routes require `X-API-Key`; farmer routes use `Authorization: Bearer <JWT>`. Timestamps are UTC ISO 8601, with `Z` preferred. Weight is grams, temperature Celsius, humidity percent, distance cm, fill percent.

| Method | Path | Body / query | Auth |
|---|---|---|---|
| GET | `/health`, `/version` | none | none |
| POST | `/auth/login` | `{"username":"farmer","password":"..."}` | none |
| GET | `/auth/me`, `/dashboard/today`, `/eggs`, `/collections`, `/environment/latest`, `/alerts`, `/insights` | query as applicable | JWT |
| POST | `/device/egg-event` | `{"client_event_id":"sn-1","weight_g":58.4,"detected_at":"..."}` | device key |
| POST | `/device/env` | `{"client_reading_id":"r1","temperature_c":29.5,"humidity_pct":62,"light_raw":2100}` | device key |
| POST | `/device/tray` | `{"client_reading_id":"r2","distance_cm":12.3}` | device key |
| POST | `/device/heartbeat` | `{"firmware_version":"1.0","wifi_rssi":-60}` | device key |
| POST | `/device/collection` | `{"action":"done"}` | device key |
| GET | `/device/config`, `/device/camera-trigger` | none | device key |
| POST | `/device/image` | JPEG multipart `file`, optional `event_id` | device key |
| GET | `/analytics/timeseries` | metric, range, date, coop_id, compare | none |
| GET | `/stream` | Server-Sent Events | none |

Duplicate client event/reading IDs are idempotent. Egg weights outside 20–100 g are stored as invalid; env temperature must be -10–60 C, humidity 0–100%; tray distance 2–400 cm. Image upload accepts JPEG up to 1 MB. `/docs` is the interactive OpenAPI reference.

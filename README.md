# Egg Monitor

Local-first poultry monitoring dashboard and API with device ingestion, analytics, and PlatformIO firmware folders.

## Quick start

1. Run `python tasks.py setup` to create the virtual environment, SQLite database, farmer login and device keys.
2. Run `python tasks.py demo` to build the dashboard, seed a year of history, start the server, and send simulator readings.
3. Open the printed URL and sign in with the username `farmer` and the generated password in `.env`. From a phone, use the LAN address on the same Wi-Fi and allow TCP port 8000 through the computer firewall.

The supplied dashboard includes farm overview, egg records, quality/coop analytics, collections, alerts, devices, and preferences. It uses the API at `/api/v1`; production builds are served by the backend from `/`. Hardware sends readings to the same backend using device API keys, and the dashboard displays the database records and can request a scale tare.

Farmer username is `farmer`; the generated password is saved in `.env`. Device API keys are in ignored `.device_keys.json`. The setup task writes generated `secrets.h` files; enter Wi-Fi name and password in each.

## Commands

`python tasks.py setup`, `run`, `demo`, `run-all`, `build-frontend`, `seed`, `simulate`, `test`, `check`, `rebuild-summaries`, `show-keys`, and `firmware-config`. `python tasks.py check` runs backend tests, simulator integration, API contract checks, and frontend lint/build.

For frontend-only development, run `npm install` and `npm run dev` from `frontend/`; Vite proxies API calls to the local backend. See [docs/INTEGRATION.md](docs/INTEGRATION.md) and [docs/FRONTEND_CONTRACT.md](docs/FRONTEND_CONTRACT.md).

For wiring, see [docs/WIRING.md](docs/WIRING.md). To use PostgreSQL, set `DATABASE_URL` in `.env` to a PostgreSQL SQLAlchemy URL and install its driver.

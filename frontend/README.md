# Egg Monitor frontend

This is the supplied React dashboard, configured to use the Egg Monitor API by default.

## Run with the backend

From the repository root, run `python tasks.py setup` and then `python tasks.py run`. In another terminal, from this directory, run `npm install` and `npm run dev`. Open `http://localhost:3000`; Vite proxies `/api` and `/health` to the backend on port 8000.

For the complete demo with seeded history and simulated device readings, run `python tasks.py demo` from the repository root. The backend serves the production dashboard at its root URL after `npm run build` or `python tasks.py build-frontend`.

The live API defaults are `VITE_API_BASE_URL=/api/v1` and `VITE_MOCK_MODE=false`. Demo mode can be selected from the app's server settings. On a phone using the hosted dashboard, use the computer's LAN address; same-origin requests then reach the API without a separate CORS configuration.

## Hardware path

ESP32 firmware sends readings to the backend using the generated device keys. The backend stores readings in SQLite by default; this dashboard reads the persisted records and device status through the farmer API. Scale tare requests are stored by the backend and consumed by the sensor on its next configuration poll. Configure Wi-Fi and server details in `firmware/*/include/secrets.h` after `python tasks.py setup`.

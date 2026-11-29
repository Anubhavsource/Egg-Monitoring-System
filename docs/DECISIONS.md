# Decisions

- The backend uses FastAPI and SQLAlchemy ORM with Alembic migrations. Run `python tasks.py setup` before starting the service so a fresh database is migrated and provisioned.
- SQLite is the local default. SQLAlchemy URL configuration also supports PostgreSQL drivers; no raw engine-specific query is used for application data (SQLite pragmas are connection settings only).
- The frontend files referenced by the integration task are absent from the checkout. API compatibility therefore follows the explicit request contract, not source verification. The API is camelCase, uses a 30-day JWT and persists preferences in the existing JSON settings table.
- The `settings` key/value JSON row stores UI preferences, tray capacity, light calibration and comfort limits; keeping these related farmer preferences together avoids unnecessary database columns. Alert title and metric badge have dedicated columns and a non-destructive migration.
- The farmer's timezone is the farm's configured timezone (default `Asia/Kolkata`). Day boundaries and chart labels use that zone; saved event timestamps remain UTC.
- Temperature and weight remain stored in Celsius and grams. Conversion is done at the API boundary according to saved preferences.
- Weight and temperature conversions are applied at response time; stored sensor and egg values remain grams and Celsius. Unknown image analysis is returned as a pending egg quality.
- Weight outside 20–100 g is retained and marked invalid. Naive device timestamps are treated as UTC; timestamps over 24 hours from server time use server time.
- Tray fill is linearly mapped from configurable 40 cm empty and 5 cm full defaults.
- The classical image estimate is a geometric heuristic, not a validated food safety or commercial grading tool.

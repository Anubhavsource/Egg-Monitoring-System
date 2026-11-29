# Frontend API contract

API base is `/api/v1`. JSON endpoints use `{"ok":true,"data":...}`; paged lists also include `page:{limit,offset,total}`. Errors include `ok:false` and `error:{code,message,details}`. Dashboard response fields use camelCase and timestamps are UTC ISO 8601 with `Z`. Farmer endpoints use `Authorization: Bearer <token>`; device endpoints retain `X-API-Key`.

Login: `POST /auth/login` with `{username,password}` returns `{token,tokenType,expiresIn,user:{username,displayName,role,language}}`. `GET /auth/me` returns `{username,displayName,role}`. Health is available at both `/health` and `/api/v1/health`.

Dashboard: `GET /dashboard/today` returns local-date egg totals, yesterday comparison, weight/quality totals, tray count/capacity/fill, hen count/day rate, environment and grade counts.

Analytics: timeseries accepts `eggs`, `total_weight`, `avg_weight`, `good_pct`, `cracked_pct`, `hen_day_pct`, `temperature`, `humidity`, and `light_hours`, along with the legacy metric aliases. Ranges are `day`, `week`, `month`, `year`, and `custom` (custom requires inclusive `from` and `to` dates). Other endpoints provide quality breakdown/trend, collection windows, weight trend, and grade distribution.

Egg records use `{id,timestamp,weightG,size,quality,qualityScore,lengthMm,widthMm,collectionBatchId,collectionBatchLabel,imageUrl,isValid}`. Photos use one-hour HMAC URLs; authenticated image requests are also accepted. Egg filters use `from`, `to`, `grade`, `quality`, `sort`, `order`, `limit`, and `offset`.

Tables support `eggs`, `environment`, `tray`, `collections`, and `alerts`. CSV routes are `/export/{source}.csv`. Collections, environment, settings, coops, devices, alerts, and insights use the shapes described in the integration endpoint table and the API's generated `/docs` reference.

SSE `/stream` authenticates with `?token=<JWT>` or a Bearer header. Events are unnamed `data:` JSON records with `type` set to `egg`, `env`, `tray`, `alert`, or `device_status`.

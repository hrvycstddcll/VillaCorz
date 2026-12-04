# VillaCorz

Beach-house booking, payment, and admin demo (Laravel API + React/Vite frontend).

## Stack
- Backend: Laravel 12 (PHP 8.2+), MySQL locally / PostgreSQL on Neon in production, Sanctum
- Frontend: React 19, TypeScript, Vite, Tailwind CSS v4

See [ARCHITECTURE.md](../ARCHITECTURE.md) for the formal system architecture graph.

## Local setup

### Backend
```bash
cd VillaCorz/backend
composer install
cp .env.example .env
php artisan key:generate
# configure DB_* in .env (default: villacorz_db on 127.0.0.1)
php artisan migrate
php artisan storage:link
php artisan db:seed
```

### Frontend
```bash
cd VillaCorz
npm install
npm run dev   # http://localhost:5173
```

### Forecasting service
The dashboard loads its core metrics without the Python SARIMAX service. Start
the service in a separate PowerShell terminal to enable model forecasts and
rolling-accuracy results; if it is unavailable, the dashboard uses its PHP
fallback forecast.
```powershell
cd VillaCorz\forecasting-service
.\start.ps1
```
Keep it running on `127.0.0.1:8001` while using Laravel locally.

The dashboard sends continuous paid room-stay-day history from January 1, 2025
through the current date to the forecasting service. Daily horizons can be
selected from 14 through 90 days. Longer outlooks are available at 6 months,
1 year, and 2 years and are displayed as monthly planning projections aggregated
from the daily forecast. The model learns Friday-to-Sunday, Philippine holiday,
long-weekend, and year-normalized January-to-December demand effects. Monthly
effects are learned from adequately covered years, require sufficient paid
stay-days, and are shrunk toward neutral and bounded when history is limited.

Backtests support 7-, 14-, 30-, 60-, and 90-day rolling windows and compare
SARIMAX with a weekday seasonal-naive baseline using MAE and WAPE. Windows of
60 days or more require at least one year of training history. The forecast
uses whichever model has the lower aggregate MAE in those rolling windows; this
avoids serving SARIMAX when it underperforms the simple baseline. Multi-year
accuracy claims require multiple complete years of representative history;
synthetic demo data validates the pipeline, not real-world accuracy.
Forecast demand means paid room-stay days; the displayed occupancy percentage
uses active services as a capacity proxy and is bounded to 0–100%.

Revenue, backtest, and occupancy charts show an overall data-based summary by
default; hovering or focusing points only updates the chart tooltip. Selecting a
point switches the panel to a concise explanation from local Ollama using only
aggregate chart values. Deselecting returns to the overall summary. If local
Ollama is unavailable or the assistant is disabled, a data-based point summary
remains visible. Graph insights always use local Ollama, even when the general
assistant provider is configured as Groq.

For a defense/demo database, run the synthetic demand seeder from `VillaCorz\backend`:
```powershell
php artisan db:seed --class=Database\Seeders\DemoDemandSeeder
```
It replaces only its own `VC-DEMAND-*` rows and targets synthetic paid stays
from January 1, 2025 through the last complete day. These paid transactions
also affect booking and revenue reports, so use them in production only when
that reporting impact is explicitly intended. Synthetic backtest results
demonstrate pipeline behavior, not real-world forecast accuracy.
For a presentation that needs future scheduled stays, set
`DEMO_DEMAND_HISTORY_END` to the desired end date before running the seeder.
Future stays remain confirmed reservations and are not given future creation
or payment timestamps.

### Start all local services
From `VillaCorz`, launch the frontend, Laravel backend, and forecasting service
in separate terminal windows. The launcher generates a Laravel key if needed
and applies pending migrations before starting the services. The forecasting
service is optional; without Python, the dashboard uses its PHP forecast
fallback.

```powershell
npm run start
```

## Demo run
Start both servers for phone demos:
```bash
cd VillaCorz/backend
php artisan demo:serve   # rewrites PAYMENT_PUBLIC_URL to the LAN IP
cd VillaCorz
npm run dev -- --host
```
React runs at `http://localhost:5173`, Laravel at the LAN IP on port 8000.
Set `FRONTEND_URL` in `.env` to the LAN IP when testing the phone "Return to VillaCorz" link.

## Tests
```bash
cd VillaCorz/backend && php artisan test
cd VillaCorz && npm run test          # vitest
cd VillaCorz && npm run build         # tsc + vite
cd VillaCorz && npm run lint
```

## Security notes
- `storage:link` is required for cancellation proof uploads.
- HSTS is only sent over HTTPS; the demo runs over HTTP on the LAN.
- Admin routes are gated by the `admin` middleware.

## Production deployment (MySQL)

1. Configure `VillaCorz/backend/.env` with MySQL credentials:
   ```env
   APP_ENV=production
   APP_DEBUG=false
   DB_CONNECTION=mysql
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_DATABASE=villacorz
   DB_USERNAME=villacorz
   DB_PASSWORD=change-me
   ```
2. Install and build:
   ```bash
   cd VillaCorz/backend && composer install --no-dev --optimize-autoloader
   cd VillaCorz && npm ci && npm run build
   ```
3. Run migrations:
   ```bash
   cd VillaCorz/backend
   php artisan migrate --force
   ```
   Do not run the full `DatabaseSeeder` against production; it resets demo
   transaction tables and assigns fixed demo account passwords. If synthetic
   forecast history is explicitly wanted, run only
   `php artisan db:seed --class='Database\Seeders\DemoDemandSeeder' --force`
   after deployment and approval of its effect on booking and revenue reports.
4. Serve `VillaCorz/backend/public` as the web root and point the frontend build at the production API origin.
5. Keep `QUEUE_CONNECTION=database` or `redis` in production and run a queue worker for emails and scheduled reports.
6. Deploy `VillaCorz/forecasting-service` with its `requirements.txt`, run it
   under a process manager, and set `FORECAST_SERVICE_URL` in the backend
   environment to its private address for model forecasts and rolling
   accuracy. Core dashboard metrics load independently, with a PHP fallback
   forecast if the service is unavailable.

## Hosted deployment (Render + Vercel)

The deployed backend is `https://villacorz-api.onrender.com` and the deployed
frontend is `https://villa-corz.vercel.app`. The Vercel `/api` and `/sanctum`
rewrites target the backend URL from `BACKEND_URL`; `CORS_ALLOWED_ORIGINS`
must include the frontend origin. The forecasting service is assumed to be at
`https://villacorz-forecast.onrender.com`, and `PAYMENT_PUBLIC_URL` uses the
backend origin so scanned QR codes reach the deployed API.

The contact form requires `CONTACT_MAIL_TO` to be set on the Render API
service to the inbox that should receive inquiries. The Render blueprint marks
this value and `BREVO_API_KEY` as manually configured secrets (`sync: false`),
so confirm both are present in the service's Environment settings. The
blueprint uses the Brevo mailer; without `CONTACT_MAIL_TO`, the form returns
503 with “The contact form is temporarily unavailable.”

Production authentication uses Sanctum Bearer tokens: the frontend stores the
token and sends `Authorization: Bearer <token>` on every API request. Cross-site
session cookies and the local `sanctum/csrf-cookie` flow are not part of the
hosted setup. Render uses file-backed cache and session stores because the Neon
pooler does not support the transactional cache increments used by request
throttling. Admin diagnostics are available at `GET /api/system/status` with
an admin Bearer token and return configuration booleans only.

Render terminates TLS before traffic reaches the container, so
`TRUSTED_PROXIES` lists the proxy ranges allowed to set forwarded headers for
HTTPS detection. Adjust that value if the platform's proxy addresses differ;
never set it to `*` in production.

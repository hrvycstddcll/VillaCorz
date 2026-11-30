# VillaCorz System Architecture

This document is the source of truth for the VillaCorz system graph. It describes runtime boundaries, request flows, deployment topology, and configuration sources in a form that stays readable in GitHub, VS Code, and other Markdown viewers with Mermaid support.

## Scope

VillaCorz has three runnable applications and one persistence layer:

- **Frontend**: React + TypeScript SPA built with Vite and Tailwind CSS.
- **Backend API**: Laravel 12 API using Sanctum bearer tokens for hosted authentication.
- **Forecasting service**: Python FastAPI service using SARIMAX for demand forecasting and backtesting.
- **Database**: MySQL for local development by default; PostgreSQL on Neon for hosted deployment.

Where documentation disagrees, manifests and deployment configs are authoritative. Current manifests declare Laravel 12, React 19, Vite 8, and hosted PostgreSQL on Neon.

The diagrams intentionally separate runtime architecture from deployment architecture. Keep node labels short, edge labels explicit, and node IDs stable across diagrams and tables.

## How to read the graphs

- Solid arrows are direct runtime calls or navigation paths.
- Dotted arrows are configuration, hosting, or build-time relationships.
- Subgraphs are trust or deployment boundaries.
- Colors are secondary; node labels and tables carry the formal meaning.

```mermaid
flowchart LR
    classDef client fill:#eff6ff,stroke:#006dfc,color:#0f172a
    classDef service fill:#f8fafc,stroke:#64748b,color:#0f172a
    classDef data fill:#f0fdf4,stroke:#16a34a,color:#0f172a
    classDef external fill:#fff7ed,stroke:#f97316,color:#0f172a

    subgraph Client["Client boundary"]
        Browser["Browser"]
        SPA["React + Vite SPA<br/>React Router, Axios, Tailwind"]
    end

    subgraph Hosting["Frontend hosting"]
        Vercel["Vercel<br/>SPA files and route rewrites"]
    end

    subgraph Runtime["Application runtime"]
        Laravel["Laravel API<br/>Sanctum, throttle, admin middleware"]
        Forecaster["Forecasting service<br/>FastAPI + SARIMAX"]
    end

    subgraph State["State"]
        DB[("PostgreSQL on Neon<br/>hosted<br/>MySQL local")]
        Files[("File-backed cache, sessions,<br/>and uploaded proof files")]
    end

    subgraph External["External services"]
        Brevo["Brevo<br/>mail"]
        Groq["Groq<br/>assistant"]
        Cloudinary["Cloudinary<br/>media"]
    end

    Browser -->|"loads app"| Vercel
    Vercel -->|"serves"| SPA
    Browser -->|"same-origin /api and /pay"| Vercel
    SPA -->|"JSON + Bearer token"| Laravel
    Vercel -->|"/api, /sanctum, /pay rewrites"| Laravel
    Laravel -->|"SQL"| DB
    Laravel -->|"read/write"| Files
    Laravel -->|"HTTPS /forecast"| Forecaster
    Laravel --> Brevo
    Laravel --> Groq
    Laravel --> Cloudinary

    class Browser,SPA client
    class Vercel,Laravel,Forecaster service
    class DB,Files data
    class Brevo,Groq,Cloudinary external
```

## Runtime layers

```mermaid
flowchart TB
    subgraph Frontend["VillaCorz frontend"]
        Pages["Pages and components<br/>src/assets/components"]
        Hooks["Hooks and feature state<br/>src/features, src/hooks"]
        ApiClients["Typed API clients<br/>src/services"]
    end

    subgraph Backend["Laravel API"]
        Routes["routes/api.php<br/>public, authenticated, admin"]
        Middleware["Sanctum auth<br/>admin gate<br/>throttle"]
        Controllers["API controllers<br/>app/Http/Controllers/Api"]
        ModelLayer["Models, requests,<br/>and domain logic"]
    end

    subgraph Forecast["Forecasting service"]
        ForecastApi["app.py endpoints<br/>/forecast, /health"]
        ForecastModel["SARIMAX model<br/>pandas + numpy"]
    end

    DB[("Database")]
    Browser["Browser"]

    Browser --> Pages
    Pages --> Hooks
    Pages --> ApiClients
    Hooks --> ApiClients
    ApiClients -->|"Axios JSON"| Routes
    Routes --> Middleware
    Middleware --> Controllers
    Controllers --> ModelLayer
    ModelLayer -->|"SQL"| DB
    Controllers -->|"history and config JSON"| ForecastApi
    ForecastApi --> ForecastModel
```

## API boundaries

| Boundary | Middleware | Representative routes | Source |
| --- | --- | --- | --- |
| Public API | Throttle only where configured | `/register`, `/login`, `/services`, `/activities`, `/page-views`, `/contact` | `VillaCorz/backend/routes/api.php:50-119`, `172-174` |
| Authenticated API | `auth:sanctum` | `/user`, `/account/*`, `/bookings`, `/payments/{reference}/status`, `/customer-assistant/chat`, review writes | `VillaCorz/backend/routes/api.php:27-48`, `70-90`, `109-116` |
| Admin API | `auth:sanctum` + `admin` | `/system/status`, `/admin/*`, `/activity-logs/*`, `/backups`, `/dashboard`, `/reports*`, `/cancellation-requests/*` | `VillaCorz/backend/routes/api.php:121-170` |
| Demo payment pages | Throttle on confirmation | `/pay/{token}` | `VillaCorz/backend/routes/web.php:23-27` |
| Health check | Public | `/demo/health` | `VillaCorz/backend/routes/web.php:13` |

## Guest booking and payment flow

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant SPA as React SPA
    participant API as Laravel API
    participant DB as Database

    B->>SPA: Browse services and select dates
    SPA->>API: GET /api/services/availability
    API->>DB: Read services and existing bookings
    DB-->>API: Availability data
    API-->>SPA: JSON availability
    B->>SPA: Submit booking
    SPA->>API: POST /api/bookings with Bearer token
    API->>DB: Create booking and payment record
    API-->>SPA: Booking reference and payment URL
    B->>API: GET /pay/{token}
    API-->>B: Demo payment page
    B->>API: POST /pay/{token}
    API->>DB: Mark payment and booking as paid
```

## Admin dashboard forecast flow

```mermaid
sequenceDiagram
    autonumber
    participant Admin as Admin browser
    participant SPA as Admin dashboard
    participant API as Laravel API
    participant DB as Database
    participant Forecast as Forecasting service

    Admin->>SPA: Open /dashboard
    SPA->>API: GET /api/dashboard with admin Bearer token
    API->>DB: Read bookings, services, reviews, and page views
    API->>Forecast: POST /forecast with history and config
    Forecast-->>API: Forecast points, backtest, and multipliers
    API-->>SPA: Summary, series, and demand forecast
    SPA-->>Admin: Render KPIs, charts, and detail panels
```

## CI and deployment topology

```mermaid
flowchart LR
    classDef source fill:#eff6ff,stroke:#006dfc,color:#0f172a
    classDef validation fill:#f8fafc,stroke:#64748b,color:#0f172a
    classDef deploy fill:#f0fdf4,stroke:#16a34a,color:#0f172a

    GH["GitHub repository"] --> CI["GitHub Actions CI<br/>validation only"]
    CI --> BackendTests["Backend job<br/>Composer, migrate, PHPUnit"]
    CI --> FrontendTests["Frontend job<br/>tsc, lint, Vite build, Vitest"]

    GH -.-> Vercel["Vercel<br/>static SPA + rewrites"]
    GH -.-> RenderApi["Render<br/>villacorz-api Docker service"]
    GH -.-> RenderForecast["Render<br/>villacorz-forecast Python service"]

    Vercel -->|"/api, /sanctum, /pay rewrites"| RenderApi
    RenderApi -->|"SQL through Neon pooler"| DB[("PostgreSQL")]
    RenderApi -->|"FORECAST_SERVICE_URL"| RenderForecast
    RenderApi --> Integrations["Brevo, Groq, Cloudinary"]

    class GH source
    class CI,BackendTests,FrontendTests validation
    class Vercel,RenderApi,RenderForecast,DB,Integrations deploy
```

## Node inventory

| Node ID | Name | Type | Responsibility | Source |
| --- | --- | --- | --- | --- |
| `SPA` / `Pages` | React frontend | Application | Routing, screens, UI state, API calls | `VillaCorz/src/App.tsx`, `VillaCorz/src/assets/components/`, `VillaCorz/src/services/` |
| `Vercel` | Frontend host | Hosting | Static Vite output and same-origin rewrites | `VillaCorz/vercel.json:3-25`, `VillaCorz/README.md:101-108` |
| `Laravel` / `API` | Laravel API | Application | Auth, authorization, business rules, persistence, reporting | `VillaCorz/backend/routes/api.php`, `VillaCorz/backend/app/Http/Controllers/Api/` |
| `RenderApi` | `villacorz-api` | Hosting | Docker-hosted Laravel API | `render.yaml:2-89` |
| `Forecaster` / `RenderForecast` | Forecasting service | Application + hosting | SARIMAX forecasting, backtesting, occupancy estimates | `VillaCorz/forecasting-service/app.py:12-68`, `349-386`, `render.yaml:91-99` |
| `DB` | Database | State | Local MySQL schema; hosted PostgreSQL on Neon | `VillaCorz/database/villacorz_db.sql`, `render.yaml:34-41` |
| `Files` | File storage | State | Hosted file cache/session storage and cancellation proof uploads | `render.yaml:42-55`, `VillaCorz/README.md:65-68` |
| `Brevo` | Mail provider | External | Transactional and contact email | `render.yaml:56-61`, `VillaCorz/backend/composer.json:14` |
| `Groq` | Assistant provider | External | Admin/customer assistant completions | `render.yaml:70-77` |
| `Cloudinary` | Media provider | External | Service image storage and delivery | `render.yaml:78-85`, `VillaCorz/backend/composer.json:10` |
| `CI` | GitHub Actions | Validation | Backend tests and frontend type/lint/build/test checks | `.github/workflows/ci.yml:8-46` |

## Edge inventory

| Edge | From | To | Protocol / mechanism | Auth | Purpose |
| --- | --- | --- | --- | --- | --- |
| E1 | Browser | Vercel | HTTPS | None | Load SPA assets and same-origin API routes |
| E2 | Vercel | SPA | Static files | None | Serve built React application |
| E3 | SPA | Laravel | Axios JSON over HTTPS | Bearer token when authenticated | Read/write application data |
| E4 | Vercel | Laravel | Reverse-proxy rewrite | Forwarded request | Route `/api`, `/sanctum`, and `/pay` to backend |
| E5 | Laravel | Database | SQL / Eloquent | DB credentials | Persist users, bookings, payments, services, reports |
| E6 | Laravel | Forecasting service | HTTPS JSON `/forecast` | Service URL config | Generate forecast and backtest series |
| E7 | Laravel | External services | Provider SDK / HTTPS | Secret env vars | Mail, assistant, and media operations |
| E8 | GitHub | CI | Webhook / Actions | Repository permissions | Validate pushes and pull requests |
| E9 | GitHub | Vercel / Render | Platform deployment config | Platform credentials | Deploy static frontend and backend services |

## Runtime configuration

| Concern | Local default | Hosted source | Notes |
| --- | --- | --- | --- |
| Frontend origin | `http://localhost:5173` | `https://villa-corz.vercel.app`, `https://villacorz.site` | Allowed origins are listed in `render.yaml:26-29`. |
| Backend origin | LAN IP on port `8000` | `https://villacorz-api.onrender.com` | See `VillaCorz/README.md:46-55`, `render.yaml:22-29`. |
| Forecaster origin | `127.0.0.1:8001` | `https://villacorz-forecast.onrender.com` | See `VillaCorz/README.md:30-37`, `render.yaml:86-89`. |
| Database | MySQL `villacorz_db` | PostgreSQL on Neon | Local default is in `VillaCorz/README.md:12-21`; hosted mode is `render.yaml:34-41`. |
| Auth | Sanctum token flow | Sanctum Bearer token | Hosted flow is described in `VillaCorz/README.md:110-116`. |
| Cache and sessions | Framework defaults | File-backed | Render settings are in `render.yaml:48-55`. |
| Queue | Local configuration | `sync` on Render | See `render.yaml:54-55`. |

## Maintenance rules

- Update this file in the same change that adds a new service, API boundary, deployment target, or external provider.
- Keep Mermaid node IDs stable; update every diagram, node table, and edge table together.
- Prefer short labels in diagrams and put detailed explanations in tables.
- Label edges with protocol, auth, or purpose when the direction alone is ambiguous.
- Use text, subgraph boundaries, and tables to convey meaning; color is only a visual aid.
- Do not replace runtime and deployment diagrams with one combined diagram; they answer different questions.
- Reconcile this document against manifests and config files before prose README statements.

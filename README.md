# HashTheCash

A personal finance tracker built for Sri Lanka. Log income, expenses and transfers in seconds, track monthly budgets and "safe to spend today" allowances, and turn bank SMS alerts into one-tap transactions.

Stylised as **#TheCash**. A learning project, built in public.

## Architecture

One repository, two apps, one backend, one database.

- **Monorepo:** npm workspaces + Turborepo
- **Web + API:** Next.js (TypeScript, Tailwind, App Router), with API route handlers as the backend
- **Mobile:** React Native + Expo (Android, EAS Build / EAS Update)
- **Database:** PostgreSQL on Neon, accessed with Drizzle ORM
- **Auth:** Better Auth
- **Validation & Finance Engine:** `@hashthecash/shared-validation` (Zod) and `@hashthecash/shared-finance` (unit-tested with Vitest), shared across web, mobile and API
- **Hosting (planned):** Vercel

```
hashthecash/
├── apps/
│   ├── web/                          # Next.js app (UI + API routes)
│   └── mobile/                       # Expo React Native app (Android SMS listener)
├── packages/
│   ├── shared-finance/               # pure LKR math, budgets & bank SMS parser (Vitest)
│   └── shared-validation/            # shared Zod schemas
└── docs/                             # project context & commit guide
```

## Design rules

- Money is stored as **integers in minor units** (`amount_minor`), never floats. Default currency is LKR.
- Transactions are one of `income`, `expense` or `transfer`. A transfer moves money between accounts and is **never counted as spending**.
- Account balances are **calculated from transactions**, not stored.
- Soft deletes, with `created_at` / `updated_at` on every table.

## Getting started

Requires Node.js (LTS), npm and Git.

```bash
npm install
npm run dev
```

The web app runs at http://localhost:3000.

### Environment variables

Create `apps/web/.env.local` (never commit this file):

```
DATABASE_URL="your-neon-connection-string"
BETTER_AUTH_SECRET="your-random-secret"
BETTER_AUTH_URL="http://localhost:3000"
```

## Scripts

Run from the repo root:

| Command | What it does |
|---|---|
| `npm run dev` | Start all apps in development |
| `npm run build` | Build all apps |
| `npm run lint` | Lint all apps |
| `npm test -w @hashthecash/shared-finance` | Run finance & SMS parser unit tests |
| `npm run db:generate -w web` | Generate SQL migration from Drizzle schema |
| `npm run db:migrate -w web` | Apply migrations to Neon |

## Mobile Builds (Android)

Run from `apps/mobile`:

```bash
eas build --platform android --profile preview
```

### Release build note (R8 obfuscation)

`react-native-android-notification-listener` fields (`app`, `title`, `text`, etc.) must be preserved from R8 renaming in release builds. This is configured via `expo-build-properties` in `apps/mobile/app.json` using `extraProguardRules`:

```
-keep class com.lesimoes.androidnotificationlistener.** { *; }
```

## Roadmap

- [x] Phase 0: monorepo + Next.js app + Neon Postgres + Better Auth
- [x] Phase 1: accounts, categories, transactions (CRUD + filters), live balances, and Sri Lankan bank SMS parser
- [x] Phase 2 (Core): dashboard API, monthly summary, category budgets, and "safe to spend today" math
- [x] Phase 4: Android app (Expo) with automatic SMS listener (R8 `-keep` fix + 10s duplicate window)
- [ ] Phase 2 (UI): production web UI overhaul (app shell, month switcher, visual charts & progress bars)
- [ ] Phase 3: recurring bills, goals, debts, CSV/Excel export
- [ ] Phase 5: offline mode, backups, polish
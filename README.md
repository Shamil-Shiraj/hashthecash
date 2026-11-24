# HashTheCash

A personal finance tracker built for Sri Lanka. Log income, expenses and transfers in seconds, track budgets and goals, and (later) turn bank SMS alerts into one-tap transactions.

Stylised as **#TheCash**. A learning project, built in public.

## Architecture

One repository, two apps, one backend, one database.

- **Monorepo:** npm workspaces + Turborepo
- **Web + API:** Next.js (TypeScript, Tailwind, App Router), with API route handlers as the backend
- **Database:** PostgreSQL on Neon, accessed with Drizzle ORM
- **Auth:** Better Auth
- **Validation:** Zod, shared across web, mobile and API
- **Mobile (planned):** React Native + Expo
- **Hosting (planned):** Vercel

```
hashthecash/
├── apps/
│   └── web/              # Next.js app (UI + API routes)
├── packages/             # shared code, added when first needed
└── docs/                 # project notes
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
```

## Scripts

Run from the repo root:

| Command | What it does |
|---|---|
| `npm run dev` | Start all apps in development |
| `npm run build` | Build all apps |
| `npm run lint` | Lint all apps |

## Roadmap

- [x] Phase 0: monorepo + Next.js app
- [ ] Phase 1: database, auth, accounts, categories, transactions
- [ ] Phase 2: dashboard, monthly budgets, charts
- [ ] Phase 3: goals, recurring bills, debts, CSV export
- [ ] Phase 4: Android app (Expo)
- [ ] Phase 5: offline mode, backups, polish
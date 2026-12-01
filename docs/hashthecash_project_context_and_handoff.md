# HashTheCash: Project Context and Handoff

> Give this file to any AI assistant (or future you) to continue the project.
> It explains what the app is, how it is built, why each decision was made, what is done, and what comes next.

**No secrets are in this file.** Never paste `.env.local` values into chats or commits.

---

## 1. What this project is

**HashTheCash** (stylised **#TheCash** in the logo only) is a personal finance tracker built for Sri Lanka.

- Built by one developer as a **learning project**, so explanations of the *why* matter as much as the code.
- Core idea: log income, expenses and transfers in seconds, see balances and budgets, and later turn Sri Lankan bank SMS alerts into one-tap draft transactions.
- **Everything must stay free** (no paid subscriptions). Vercel Hobby and Neon Free are for personal, non-commercial use.
- Technical names always use `hashthecash` (the `#` cannot appear in package names, domains or URLs).

### Planned Sri Lanka-specific features
- Quick add in under 5 seconds (big keypad, recent categories, default account)
- Bank SMS auto-import on Android (Commercial, Sampath, HNB, BOC, People's) into draft transactions
- Account types: cash, bank, wallets (FriMi, Genie, iPay), credit cards, savings
- Lending/borrowing tracker for friends
- Fixed deposit and T-bill tracker with maturity dates
- Recurring reminders (electricity, water, internet, reloads, insurance)
- Monthly review: income vs expense, top categories, savings rate
- Money method: monthly category budgets, 50/30/20 as default, a "safe to spend today" figure (remaining budget / days left)

---

## 2. Architecture

**One repo, two apps, one backend, one database.**

```
Web app (Next.js)  ─┐
                    ├──> API route handlers ──> Drizzle ORM ──> Neon PostgreSQL
Android app (Expo) ─┘    (on Vercel, with
  (later)                 Better Auth + Zod)

Shared packages (Zod schemas, finance math) are imported by web, API and Android.
```

| Layer | Tech | Why |
|---|---|---|
| Monorepo | npm workspaces + Turborepo | Shared code written once; one command runs everything |
| Web + API | Next.js (TypeScript, Tailwind, App Router, `src/` dir) | Same language as mobile; route handlers are the backend |
| Database | PostgreSQL on Neon (Singapore region) | Relational money data needs constraints and transactions |
| ORM | Drizzle (`drizzle-orm`, `drizzle-kit`, Neon HTTP driver) | Type-safe queries and replayable SQL migrations |
| Auth | Better Auth (email + password only) | Do not hand-roll auth for financial data |
| Validation | Zod, in `packages/shared-validation` | Same rules on web, API and mobile |
| Business logic | `packages/shared-finance` + Vitest | Money math must be tested and identical everywhere |
| Data fetching (planned) | TanStack Query | Caching; helps offline on mobile later |
| Hosting (planned) | Vercel Hobby | Free for personal use |
| Mobile (planned) | Expo + React Native + Expo Router | Same language; runs on Samsung Galaxy A52 |

### Design rules (do not break these)

1. **Money is integers.** Store `amount_minor` (Rs. 850 is `85000`), never floats. Currency field defaults to `LKR`.
2. **Transaction type is `income | expense | transfer`.** A transfer moves money between two of the user's accounts and is **never counted as spending or income**.
3. **Balances are calculated, never stored:** opening balance plus transactions, through the tested `accountBalance` function.
4. **The API is the only door to the database.** Clients never talk to Postgres directly.
5. **The server decides `userId`** from the verified session. The client never sends it.
6. **Soft deletes** (`deleted_at`) and `created_at` / `updated_at` on every finance table. Every read filters `deleted_at IS NULL`.
7. **Validate twice:** Zod at the API for friendly errors, database `CHECK` constraints as the last line of defence.
8. Do not scaffold empty packages. Add a package when the first real code needs it.

---

## 3. Repository layout (current)

```
hashthecash/
├── apps/
│   └── web/
│       ├── drizzle/                 # generated SQL migrations (commit these)
│       ├── drizzle.config.ts
│       ├── next.config.ts           # transpilePackages for shared packages
│       ├── .env.local               # SECRETS, gitignored, never commit
│       └── src/
│           ├── app/
│           │   ├── page.tsx                       # protected home (links to accounts & categories)
│           │   ├── sign-out-button.tsx
│           │   ├── signup/page.tsx
│           │   ├── login/page.tsx
│           │   ├── accounts/
│           │   │   ├── page.tsx                   # list accounts (server component)
│           │   │   └── create-account-form.tsx    # client component
│           │   ├── categories/
│           │   │   ├── page.tsx                   # list income/expense categories (server component)
│           │   │   └── create-category-form.tsx   # client component
│           │   └── api/
│           │       ├── auth/[...all]/route.ts     # mounts Better Auth
│           │       ├── accounts/route.ts          # GET + POST accounts
│           │       └── categories/route.ts        # GET + POST categories (validates parentId ownership/type)
│           ├── db/
│           │   ├── index.ts          # the `db` object (registers BOTH schemas)
│           │   ├── schema.ts         # finance tables (hand-written)
│           │   └── auth-schema.ts    # auth tables (GENERATED by Better Auth CLI)
│           └── lib/
│               ├── auth.ts             # server-side Better Auth config (with user.create.after hook)
│               ├── auth-client.ts      # browser-side auth client
│               └── seed-categories.ts  # seeds 15 default Sri Lankan income/expense categories
├── packages/
│   ├── shared-finance/      # accountBalance, formatLKR + Vitest tests
│   └── shared-validation/   # Zod schemas (ACCOUNT_TYPES, createAccountSchema, CATEGORY_TYPES, createCategorySchema)
├── docs/
│   ├── commit-guide.md
│   └── PROJECT_CONTEXT.md   # this file
├── turbo.json
├── package.json             # workspaces config (has "packageManager" field)
└── README.md
```

Workspace package names: `@hashthecash/shared-finance`, `@hashthecash/shared-validation`. The web app is the workspace named `web`.

---

## 4. Database

Neon Postgres, migrated with Drizzle. 7 tables exist.

### Finance tables (`src/db/schema.ts`)

- **accounts:** `id` (uuid), `userId` (text), `name`, `type` (enum: cash, bank, wallet, credit_card, savings), `currency` (default `LKR`), `openingBalanceMinor` (bigint, default 0), plus timestamps (`createdAt`, `updatedAt`, `deletedAt`)
- **categories:** `id`, `userId`, `name`, `type` (enum: income, expense), `parentId` (nullable uuid), `icon`, plus timestamps
- **transactions:** `id`, `userId`, `type` (enum: income, expense, transfer), `amountMinor` (bigint), `accountId` (FK), `toAccountId` (FK, transfers only), `categoryId` (FK, nullable), `date`, `payee`, `note`, plus timestamps
  - `CHECK amount_positive`: `amount_minor > 0` (direction comes from `type`, not a sign)
  - `CHECK transfer_rules`: a transfer must have a `to_account_id`, no category, and a destination different from the source; non-transfers must have no `to_account_id`

### Auth tables (`src/db/auth-schema.ts`, generated)

`user`, `session`, `account`, `verification`. The Better Auth `user.id` is **text**, which is why finance tables use `userId` as text.

**Do not hand-edit `auth-schema.ts`.** Regenerate it with:
```
cd apps/web
npx auth@latest generate --config src/lib/auth.ts --output src/db/auth-schema.ts
```

### Planned tables
`budgets` (category, month, limit), `goals`, `recurring_rules`, `debts`.

### Migration workflow
```
npm run db:generate -w web   # reads schema files, writes SQL into apps/web/drizzle/
npm run db:migrate -w web    # applies that SQL to Neon
npm run db:studio -w web     # browser view of the tables
```
Always read the generated SQL before migrating. Commit the `drizzle/` folder.

`drizzle.config.ts` must list **both** schema files:
```ts
schema: ["./src/db/schema.ts", "./src/db/auth-schema.ts"],
```

---

## 5. How the key pieces work

### The `db` object must register both schemas
`src/db/index.ts`:
```ts
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "@/db/schema";
import * as authSchema from "@/db/auth-schema";

export const db = drizzle(neon(process.env.DATABASE_URL!), {
  schema: { ...schema, ...authSchema },
});
```
Without `authSchema`, Better Auth throws "Drizzle schema mismatch: Missing tables user, session, account, verification" even though the tables exist in the database.

### Authentication & Default Seeding
- `lib/auth.ts` (server only): `betterAuth({ database: drizzleAdapter(db, { provider: "pg" }), emailAndPassword: { enabled: true }, databaseHooks: { user: { create: { after: async (user) => { await seedDefaultCategories(user.id); } } } } })`
- `lib/seed-categories.ts`: batch-inserts 15 Sri Lankan starter categories (10 expense, 5 income) with Lucide icon identifiers whenever a new user signs up.
- `app/api/auth/[...all]/route.ts` mounts Better Auth's endpoints (`/api/auth/sign-up/email`, `/api/auth/sign-in/email`, `/api/auth/sign-out`, and so on) with `toNextJsHandler(auth.handler)`.
- `lib/auth-client.ts` (browser): `createAuthClient()` from `better-auth/react`.
- **Getting the current user on the server** (the pattern every protected page and API route uses):
  ```ts
  const session = await auth.api.getSession({ headers: await headers() });
  const userId = session?.user.id; // null means unauthenticated
  ```
- Env vars needed in `apps/web/.env.local`: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (`http://localhost:3000` in dev; set all three in the Vercel dashboard for production).

### API route pattern (see `app/api/accounts/route.ts` and `app/api/categories/route.ts`)
1. Get `userId` from the session, or return `401`.
2. Parse the body with a shared Zod schema using `safeParse`, or return `400` with messages.
3. Verify ownership of any referenced foreign keys (e.g., `parentId` on categories; `accountId`, `toAccountId`, `categoryId` on transactions) to prevent IDOR bugs.
4. Insert with `{ ...parsed.data, userId }`. The server sets the owner.
5. Reads filter by `userId` **and** `deletedAt IS NULL`.

### Pages
- Server components read the session and the database directly (no self-API-call) and `redirect("/login")` when there is no session.
- Small client components (`"use client"`) hold forms and call the API, then `router.refresh()` to re-run the server component.

### Rupees to minor units
Forms convert user input with `Math.round(parseFloat(value) * 100)`. The `Math.round` matters because floating point can give `250049.99999999997`. This is the only place floats touch money, and it is rounded immediately.

### Shared packages
- Each is raw TypeScript (`"main": "src/index.ts"`), with no build step.
- They **must** be listed in `transpilePackages` in `apps/web/next.config.ts`:
  ```ts
  transpilePackages: ["@hashthecash/shared-finance", "@hashthecash/shared-validation"],
  ```
- A workspace package only exists if it has its own `package.json` directly inside its folder.
- `shared-finance` exports `Tx`, `accountBalance(accountId, openingMinor, txs)` and `formatLKR(minor)`, with 8 Vitest tests (run `npm test -w @hashthecash/shared-finance`). The key test: a transfer does not change total wealth.
- `shared-validation` exports `ACCOUNT_TYPES`, `createAccountSchema`, `CreateAccountInput`, `CATEGORY_TYPES`, `createCategorySchema`, `CreateCategoryInput`.

---

## 6. Status

### Done
- Phase 0: monorepo, Next.js app, private GitHub repo, README, commit guide
- Neon project, Drizzle config and migrations, finance schema
- `shared-finance` with tests
- Auth: Better Auth config, generated auth tables, sign-up, login, sign-out, protected home page
- `shared-validation` with `createAccountSchema` and `createCategorySchema`
- Accounts API (GET, POST) + Accounts page (list and create form) — merged to `main`
- Categories: default Sri Lankan categories seeder hooked into `user.create.after`, Categories API (GET, POST with `parentId` ownership/type check), Categories page (split Expense/Income lists + create form), Home page navigation links — merged to `main`

### Current branch
`main` (ready to cut `feat/transactions`).

### Known gap
The accounts list still shows the **opening balance**, not the true current balance. Real balances will be wired up once transactions are built.

### Next steps (in order)
1. **Transactions API:** add `createTransactionSchema` in `shared-validation` using a discriminated union on `type` (`income | expense | transfer`) so transfers require `toAccountId` (`toAccountId !== accountId`) and forbid `categoryId`, while income/expense forbid `toAccountId`. Mirror the DB `CHECK` rules. In `POST /api/transactions`, verify that referenced `accountId`, `toAccountId`, and `categoryId` belong to the logged-in user (and that `category.type` matches `tx.type`).
2. **Add-transaction form** supporting `income`, `expense`, and `transfer` (dynamically toggling category vs destination account fields).
3. **Transactions list & live balances:** list transactions with account/category names, and compute per-account **current balance** using `accountBalance` from `shared-finance`. Update `/accounts` (and `/`) to display live balances.
4. Then: dashboard, monthly budgets and "safe to spend today", charts (Recharts), TanStack Query, goals, recurring bills, debts, CSV export.
5. Then the Expo Android app (auth, quick-add, list, dashboard), SMS parsing, offline cache (`expo-sqlite`, only if needed), Sinhala/Tamil i18n.
6. Add a Vitest test for any new money logic.
7. Deploy to Vercel Hobby (set env vars; Neon branches for dev vs prod).

---

## 7. Working agreement for any AI continuing this project

- The developer is a UCSC Information Systems student aiming at Business Analyst / Product Manager internships with a "Technical BA" angle, and wants to **understand the architecture and reasoning**, not just copy code. Explain **why**, and add a short "what's happening" note on each step.
- Style: casual and direct. Go **one small step at a time**, with each step ending in something checkable.
- Environment: Windows 11, VS Code, PowerShell, Node LTS, npm.
- Keep everything **free**. Check pricing before suggesting any paid service.
- Be honest about uncertainty, and verify current library APIs (Better Auth, Drizzle and Next.js change often) instead of relying on memory.
- Tests first for money logic.

### Git conventions
- **Never work on `main`.** One branch per piece of work: `feat/...`, `fix/...`, `chore/...`, `docs/...`.
- Loop: `git switch main`, `git pull`, `git switch -c feat/x`, work and commit small, `git push -u origin feat/x`, open a Pull Request, review the diff, merge, delete the branch.
- **Conventional Commits:** `type(scope): description` (lowercase, present tense). Types: `feat`, `fix`, `chore`, `docs`, `refactor`, `test`, `style`. Scopes: `web`, `db`, `auth`, `finance`, `validation`, `accounts`, `categories`, `transactions`, `mobile`. Full guide in `docs/commit-guide.md`.
- Run `git status` before `git add .` and make sure `.env.local` is never staged.

---

## 8. Gotchas already hit (save yourself the time)

| Symptom | Cause | Fix |
|---|---|---|
| `npm i @hashthecash/shared-finance` returns 404 | Package folder had no `package.json`, so npm did not see a workspace and asked the public registry | Add `package.json` directly inside the package folder, then `npm install` |
| Red squiggle on `./schema` import | Stale editor cache, or file in a different folder | Use the `@/db/schema` alias; restart the TS server if needed |
| Sign-up route 404 | Catch-all folder not named exactly `[...all]`, or in the wrong place | Must be `src/app/api/auth/[...all]/route.ts`; create the folder in the VS Code explorer, not PowerShell (brackets act as wildcards) |
| Sign-up 500: "Drizzle schema mismatch, Missing tables" | `db` was created with only `schema.ts` | Register both `schema` and `authSchema` in `src/db/index.ts` |
| `MODULE_TYPELESS_PACKAGE_JSON` warning from the Better Auth CLI | CLI reads a TypeScript file | Harmless. Do not add `"type": "module"` to the web package |
| `create-next-app` asks about React Compiler, Cache Components, AGENTS.md | Newer Next.js prompts | Chose No for React Compiler and Cache Components; `src/` dir Yes; keep default alias |
| Turborepo needs to know the package manager | Missing field | Root `package.json` has `"packageManager": "npm@<version>"` |
| Pasting `type: "banana"` alone in the browser console does nothing | It is just a JS label | Paste the full `fetch(...)` call |
| `console.table(r)` on `fetch()` prints Response metadata | `.json()` wasn't awaited first | Run `console.table(await (await fetch("/api/...")).json())` |
| `[[Prototype]]: Object` in console | Normal expanded-object display, not an error | Use `console.table(...)` to view results |

### Watch later
Neon's HTTP driver does **not** support database transactions. Sign-up works fine on it. If a future multi-statement write (for example a transfer that must be atomic) needs a real transaction, switch `src/db/index.ts` to the WebSocket driver (`drizzle-orm/neon-serverless` with a `Pool`).

---

## 9. Commands cheat sheet

```powershell
npm run dev                              # start everything (web at http://localhost:3000)
npm test -w @hashthecash/shared-finance  # run finance tests
npm run db:generate -w web               # schema to SQL migration file
npm run db:migrate -w web                # apply migration to Neon
npm run db:studio -w web                 # browse tables
npm i <pkg> -w web                       # install into the web app
npm i -D <pkg> -w <workspace-name>       # install a dev dependency into a package
```
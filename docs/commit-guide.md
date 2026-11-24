# Commit message guide

HashTheCash uses **Conventional Commits**. Keep this open when you commit.

## Format

```
type(scope): short description
```

- **type**: what kind of change it is (see table below)
- **scope** (optional): which part of the project, in brackets, e.g. `web`, `db`, `auth`, `finance`
- **description**: lowercase, present tense, no full stop, ideally under 70 characters

Write the description as "this commit will...":

- Good: `add accounts page`
- Bad: `added accounts page`, `Added Accounts Page.`

## Types

| Type | Use for | Example |
|---|---|---|
| `feat` | A new feature | `feat(accounts): add create account form` |
| `fix` | A bug fix | `fix(balance): handle transfers to same account` |
| `chore` | Setup, tooling, dependencies, config | `chore: install drizzle and neon driver` |
| `docs` | README or docs only | `docs: add commit guide` |
| `refactor` | Restructure code, same behaviour | `refactor(finance): simplify accountBalance` |
| `test` | Add or change tests | `test(finance): cover transfer balances` |
| `style` | Formatting only, no logic change | `style: run prettier` |

## Scopes for this project

Use whichever fits. Skip the scope if the change is repo-wide.

| Scope | Area |
|---|---|
| `web` | Next.js app, pages, UI |
| `db` | Drizzle schema, migrations |
| `auth` | Better Auth, login, sessions |
| `finance` | `shared-finance` package, balance math |
| `validation` | `shared-validation` package, Zod schemas |
| `mobile` | Expo Android app (later) |

## Before every commit

1. `git status` to see exactly what changed
2. Make sure no secrets are staged (`.env.local` must never appear)
3. `git add <files>` (or `git add .` once you've checked status)
4. `git commit -m "type(scope): description"`
5. `git push`

## Habits that matter

1. **One logical change per commit.** "Add schema" and "add login page" are two commits.
2. **Commit when something works**, not as a giant dump at the end of the day.
3. **Never commit secrets.** If a connection string ever lands in a commit, rotate it in Neon. Deleting the file later does not remove it from git history.
4. **Check `git status` before `git add .`**

## Fixing a bad message

Only for the latest commit, and only if it is **not pushed yet**:

```
git commit --amend -m "better message"
```

If it is already pushed, leave it and do better next time.

## Examples for upcoming work

```
chore(web): add drizzle and neon dependencies
feat(db): add accounts, categories and transactions schema
feat(finance): add accountBalance with tests
feat(auth): add better auth sign up and login
feat(web): add transaction form for income, expense and transfer
fix(finance): exclude transfers from spending totals
docs: update roadmap progress
```

## Breaking changes (rare)

Add `!` after the type or scope if a change breaks existing behaviour or data shape:

```
feat(db)!: store amounts as minor units
```

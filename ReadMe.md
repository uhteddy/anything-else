# Anything Else

**Anything Else** is a browser-based, live classroom review game designed around collaborative small groups and open-ended written responses. Instructors create reusable open-response question sets and host live sessions with a 6-digit Game PIN and scannable QR code; students join from personal phones or laptops without creating an account, get sorted into balanced color-coded groups, and submit one shared written answer per question. [TypeSafe AI (Jev)](https://typesafe.ai/) evaluates each group answer in seconds for correctness and partial-credit completeness and screens lobby nicknames for classroom appropriateness, backed by manual instructor grading and live score overrides. When a game finishes, all student records and submitted answers are automatically deleted while anonymous group standings remain visible.

- **Live Application:** [https://www.anythingelse.app/](https://www.anythingelse.app/)
- **Project Website & SRS:** [https://www.anythingelse.app/project](https://www.anythingelse.app/project)
- **Built With:** Next.js 16 + Local/Cloud Supabase (PostgreSQL 17, Auth, Realtime, RLS) + Drizzle ORM + TypeSafe AI (Jev)

Everything in the backend is defined as code—no clicking around in the Supabase UI required.

---

## Quick Start (Local Development)

1. **Install and start Docker:**
   - Install **Docker Desktop** for macOS, Windows, or Linux by following the official guide: [Get Docker — Docker Docs](https://docs.docker.com/get-started/get-docker/).
   - Launch Docker Desktop and wait until it finishes starting. Confirm Docker is ready by running `docker info` in the terminal without errors.
2. **Install the NPM packages:**
   ```bash
   npm install
   ```
3. **Copy the example environment file:**
   ```bash
   cp .env.example .env.local
   ```
4. **Pull the Supabase Docker images and start the local containers (Database, Auth, Realtime, Storage):**
   ```bash
   npm run db:start
   ```
   Running `npm run db:start` automatically downloads/installs all necessary Supabase Docker images (on the first run, this may take a few minutes), starts the local Docker containers, and applies all SQL migrations in `supabase/migrations/`.
5. **Populate the environment variables in `.env.local`:**
   Environment variables are not populated automatically. Copy the values printed in the terminal by `npm run db:start` (or run `npx supabase status -o env` at any time to view them again) into `.env.local`:

   | `.env.local` Variable | Supabase CLI Output Field | Local Default Example |
   | :--- | :--- | :--- |
   | `POSTGRES_URL` | **Database → URL** (`DB_URL`) | `postgresql://postgres:postgres@127.0.0.1:54322/postgres` |
   | `NEXT_PUBLIC_SUPABASE_URL` | **APIs → Project URL** (`API_URL`) | `http://127.0.0.1:54321` |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | **Authentication Keys → Publishable** (`PUBLISHABLE_KEY`) | `sb_publishable_...` |
   | `NEXT_PRIVATE_SUPABASE_SECRET_KEY` | **Authentication Keys → Secret** (`SECRET_KEY`) | `sb_secret_...` |
   | `SUPABASE_JWT_SECRET` | **JWT Secret** (`JWT_SECRET`) | `super-secret-jwt-token-with-at-least-32-characters-long` |

   *(Optional: set `JEV_API_KEY` to use live TypeSafe AI grading; leaving it blank enables the built-in local stub grader, and setting `JEV_MODE=fail` simulates a Jev outage for testing manual backup grading.)*

6. **Start the Next.js frontend:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

---

## How the Codebase is Structured

- **[`db/schema.ts`](./db/schema.ts)** — **Single source of truth for the database schema.** Defines all tables, columns, enums, constraints, indexes, and Row-Level Security (RLS) policies in TypeScript.
- **[`db/index.ts`](./db/index.ts)** — **Drizzle ORM client.** Used in Server Components, Server Actions, and API routes to run type-safe transactional SQL queries.
- **[`lib/supabase.ts`](./lib/supabase.ts)** — **Supabase client.** Used for Supabase Auth, Realtime subscriptions, and Storage.
- **[`lib/game/`](./lib/game/)** — **Authoritative game engine and domain logic.** Contains phase transitions, balanced color grouping, scoring, TypeSafe AI (Jev) client/stub, scoped student JWT signing, Question Set CRUD, and Realtime session sync.
- **[`drizzle.config.ts`](./drizzle.config.ts)** — Tells Drizzle to read `db/schema.ts` and generate SQL migration files directly into `supabase/migrations/`. Drizzle does not apply migrations.
- **[`supabase/config.toml`](./supabase/config.toml)** — Local Supabase configuration as code (ports, auth providers, storage settings).

---

## Common Database & Verification Commands

| Command | What it does |
| :--- | :--- |
| `npm run db:start` | Pulls any missing Supabase Docker images, starts the local containers, and applies migrations |
| `npm run db:stop` | Stops the local Supabase Docker containers |
| `npm run db:generate` | Generates a new SQL migration in `supabase/migrations/` from changes in `db/schema.ts` |
| `npm run db:migrate` | Applies pending Supabase migrations to the local database |
| `npm run db:push` | Alias for applying pending Supabase migrations locally |
| `npm run db:reset` | Wipes the local database and re-runs all migrations in `supabase/migrations/` from scratch |
| `npm run db:studio` | Opens Drizzle Studio to inspect/edit local database rows |
| `npm test` | Runs all 6 Vitest suites (27 unit, RLS, Auth/Proxy, API, and live Realtime E2E tests) |
| `npm run lint` | Runs ESLint across the codebase |

### Migration workflow

1. Edit `db/schema.ts`.
2. Run `npm run db:generate` to create a SQL migration in `supabase/migrations/`.
3. Run `npm run db:migrate` to apply pending migrations through Supabase.
4. Run `npm run db:reset` when a clean local database is needed.

Do not run `drizzle-kit migrate` or `drizzle-kit push`. Those commands use Drizzle's separate migration state and can try to apply SQL that Supabase has already recorded in its migration history.

---

## Dependencies and Third-Party Licenses

The application relies on the following direct open-source packages and external services. Each package's license matches its published package manifest.

### Runtime Dependencies

| Dependency | Purpose in the Project | License | Links |
| :--- | :--- | :--- | :--- |
| **Next.js** (`next`) | Full-stack React framework (App Router, Turbopack, API Route Handlers) | [MIT](https://github.com/vercel/next.js/blob/canary/license.md) | [Website](https://nextjs.org/) · [License](https://github.com/vercel/next.js/blob/canary/license.md) |
| **React & React DOM** (`react`, `react-dom`) | Interactive UI rendering for instructor and student screens | [MIT](https://github.com/facebook/react/blob/main/LICENSE) | [Website](https://react.dev/) · [License](https://github.com/facebook/react/blob/main/LICENSE) |
| **Supabase JS & SSR** (`@supabase/supabase-js`, `@supabase/ssr`) | Instructor authentication, Realtime WebSocket subscriptions, and RLS-scoped client access | [MIT](https://github.com/supabase/supabase-js/blob/master/LICENSE) | [Docs](https://supabase.com/docs) · [JS License](https://github.com/supabase/supabase-js/blob/master/LICENSE) · [SSR License](https://github.com/supabase/ssr/blob/main/LICENSE) |
| **Drizzle ORM** (`drizzle-orm`) | Type-safe relational schema definition and transactional SQL queries | [Apache-2.0](https://github.com/drizzle-team/drizzle-orm/blob/main/LICENSE) | [Website](https://orm.drizzle.team/) · [License](https://github.com/drizzle-team/drizzle-orm/blob/main/LICENSE) |
| **Postgres.js** (`postgres`) | PostgreSQL client driver used by Drizzle ORM | [Unlicense](https://github.com/porsager/postgres/blob/master/UNLICENSE) | [GitHub](https://github.com/porsager/postgres) · [License](https://github.com/porsager/postgres/blob/master/UNLICENSE) |
| **jose** (`jose`) | HS256 JWT signing and verification for 6-hour scoped student game sessions | [MIT](https://github.com/panva/jose/blob/main/LICENSE.md) | [GitHub](https://github.com/panva/jose) · [License](https://github.com/panva/jose/blob/main/LICENSE.md) |
| **qrcode.react** (`qrcode.react`) | SVG QR code rendering on the host lobby screen linking directly to `/join?pin=...` | [ISC](https://github.com/zpao/qrcode.react/blob/trunk/LICENSE) | [GitHub](https://github.com/zpao/qrcode.react) · [License](https://github.com/zpao/qrcode.react/blob/trunk/LICENSE) |
| **DiceBear Core** (`@dicebear/core`) | Deterministic SVG avatar generation engine | [MIT](https://github.com/dicebear/dicebear/blob/main/LICENSE) | [Website](https://www.dicebear.com/) · [License](https://github.com/dicebear/dicebear/blob/main/LICENSE) |
| **DiceBear Styles — Critters** (`@dicebear/styles`) | Student critter avatars (`critters.json`) rendered across lobby, grouping, and leaderboard views | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) (Critters artwork by [DiceBear](https://www.dicebear.com/)) / [MIT](https://github.com/dicebear/styles/blob/main/LICENSE.md) (package shims) | [DiceBear](https://www.dicebear.com/) · [Styles License](https://github.com/dicebear/styles/blob/main/LICENSE.md) |

### Development, Styling & Testing Dependencies

| Dependency | Purpose in the Project | License | Links |
| :--- | :--- | :--- | :--- |
| **TypeScript** (`typescript`) | Static type checking across application, database schema, and tests | [Apache-2.0](https://github.com/microsoft/TypeScript/blob/main/LICENSE.txt) | [Website](https://www.typescriptlang.org/) · [License](https://github.com/microsoft/TypeScript/blob/main/LICENSE.txt) |
| **Tailwind CSS** (`tailwindcss`, `@tailwindcss/node`, `@tailwindcss/turbopack`) | Utility-first CSS styling engine | [MIT](https://github.com/tailwindlabs/tailwindcss/blob/main/LICENSE) | [Website](https://tailwindcss.com/) · [License](https://github.com/tailwindlabs/tailwindcss/blob/main/LICENSE) |
| **daisyUI** (`daisyui`) | Component and theme classes powering the Arcade UI | [MIT](https://github.com/saadeghi/daisyui/blob/master/LICENSE) | [Website](https://daisyui.com/) · [License](https://github.com/saadeghi/daisyui/blob/master/LICENSE) |
| **Drizzle Kit** (`drizzle-kit`) | SQL migration generator and Drizzle Studio CLI | [MIT](https://github.com/drizzle-team/drizzle-orm/blob/main/drizzle-kit/LICENSE) | [Website](https://orm.drizzle.team/) · [License](https://github.com/drizzle-team/drizzle-orm/blob/main/drizzle-kit/LICENSE) |
| **Supabase CLI** (`supabase`) | Local Docker stack orchestration and migration runner | [MIT](https://github.com/supabase/cli/blob/main/LICENSE) | [GitHub](https://github.com/supabase/cli) · [License](https://github.com/supabase/cli/blob/main/LICENSE) |
| **Vitest** (`vitest`) | Automated unit, RLS, API, and Realtime E2E test runner | [MIT](https://github.com/vitest-dev/vitest/blob/main/LICENSE.md) | [Website](https://vitest.dev/) · [License](https://github.com/vitest-dev/vitest/blob/main/LICENSE.md) |
| **ESLint & Plugins** (`eslint`, `eslint-config-next`, `eslint-plugin-tailwind-canonical-classes`) | Code quality, Next.js best-practice checks, and Tailwind class linting | [MIT](https://github.com/eslint/eslint/blob/main/LICENSE) | [ESLint](https://eslint.org/) · [License](https://github.com/eslint/eslint/blob/main/LICENSE) |

### External Services

- **[TypeSafe AI (Jev)](https://typesafe.ai/):** External proprietary System One API (`https://api.typesafe.ai/v1/systemone`) used over HTTPS for automated open-response answer evaluation and classroom username moderation. Usage is subject to TypeSafe AI's terms of service; local development does not require an API key thanks to the built-in stub client.

---

## License

**Anything Else** was created by **Team 3** (Cassie Manning, David Suy, Samuel Pimentel, Senghak Heng, and Teddy Hartling) for **COMP.4110 Software Engineering I (Fall 2026)** at the University of Massachusetts Lowell.

No standalone open-source license file is currently attached to this repository; all original source code and course documentation remain **All Rights Reserved** by the authors unless a license is explicitly added. All third-party libraries, tools, and avatar artwork listed in [Dependencies and Third-Party Licenses](#dependencies-and-third-party-licenses) remain the property of their respective copyright holders and are used in accordance with their individual licenses (MIT, Apache-2.0, ISC, Unlicense, and CC0 1.0).

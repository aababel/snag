# Snag

_Know when to snag it._

Snag is a mobile-first shopping intelligence and gift-planning web app. You keep shopping lists, record the prices you see, and Snag tells you whether to buy now, consider it, or wait. It also has a shopping calendar with a task checklist, purchase tracking (including tax and shipping), a budget, and JSON backup and restore.

Data is stored in your browser (localStorage) first, so Snag works with no account and no setup. Two optional pieces sit on top: sign in with an email link to sync across devices through Supabase (a local-first engine that keeps offline edits; see [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md)), and a "Check price" button that reads a single public product page you link to. Snag never runs background price tracking, so every price is either one you entered or one you asked it to check, and each is labelled with where it came from. The first run starts with the owner's Christmas 2026 planning list (historical planning prices, not live prices).

Live at https://snag-ten-fawn.vercel.app/ (deployed on Vercel). Status: MVP, tagged `v0.1.0`. See [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md) and [docs/ROADMAP.md](docs/ROADMAP.md). Scope is in [docs/PRODUCT_REQUIREMENTS.md](docs/PRODUCT_REQUIREMENTS.md).

## What it does

- **Lists and items:** lists per person or occasion; items with color, size, retailer, links, reference price, buy target, optional consider-up-to price, and availability.
- **Price history:** dated, append-only observations with an accessible SVG chart and a table.
- **Recommendations:** Buy now (at or below target), Consider (up to target + 15% by default, adjustable globally and per item), Wait, or Unknown (no price or no target). Out-of-stock items are never Buy now. Every verdict explains itself.
- **Home:** where you stand against your budget, today's tasks, and what needs attention.
- **Calendar and tasks:** your own price checks and reminders, kept separate from promotions a retailer has confirmed (which require a source). Snag never guesses sale dates.
- **Purchases and budget:** record what you paid with discount, tax, shipping, and a return deadline. The budget is optional and only what you set.
- **Suggested targets:** a clearly labelled starting point for a buy target (reference price minus a percentage you set, default 20), with its reason; it never applies itself and is not a prediction of any sale.
- **Check price and images:** Vercel functions (`/api/check-price`, `/api/link-preview`) read one public product page (JSON-LD, then Open Graph), obey robots.txt, block private addresses and never work around a 403, 429 or captcha. Failures are shown in plain words and the last good price stays, marked stale.
- **Cross-device sync (optional):** Supabase email-link sign-in, owner-only row-level security, and a local-first sync engine. Not yet verified against a live project (see [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md)).
- **Backup:** export to JSON; import with validation and a confirmation step.
- Light and dark themes (follows your device, with a manual override).

## Requirements

Node.js 22.13 or newer and npm.

## Install and run

```sh
npm ci                                    # clean install from the lockfile (npm install also works)
npm run dev -- --port 5173 --strictPort   # dev server at http://localhost:5173
npm run build                             # typecheck and production build
```

## Test and check

```sh
npm test               # unit and component tests (Vitest)
npm run test:coverage  # unit tests with coverage (domain logic must stay above 80%)
npm run test:e2e       # Playwright end-to-end and accessibility (axe) tests
npm run typecheck      # TypeScript
npm run lint           # ESLint
npm run format:check   # Prettier (npm run format to fix)
```

`npm run dev` serves the app only. The image finder's function (`/api/link-preview`, see ARCHITECTURE) runs on Vercel; to try it locally run `npx vercel dev` (it needs your own Vercel login, which this repo never stores). Without it the app works and simply keeps the letter tiles.

**Deploy check:** after each deploy, open `/api/link-preview?url=https://example.com` on the live site. Expected: JSON with `"imageUrl": null` (and a reason). A `500 FUNCTION_INVOCATION_FAILED` means the function crashed on load. Relative imports under `api/` must end in `.js` (the package is an ES module), which `api/_lib/runtime.test.ts` checks.

End-to-end tests start the dev server themselves. Locally they use the installed Microsoft Edge (`channel: msedge`); in CI they use Playwright's Chromium (`npx playwright install --with-deps chromium`). Automated tests run in desktop and mobile-sized Chromium/Edge profiles (no WebKit); real iPhone Safari was verified by the owner by hand (see [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md)).

## Where things are

```
src/domain/      money, ids, dates, schemas, pricing, recommendations, budget, purchases, seed
src/data/        pure mutations and the data provider (load, seed, validate, save)
src/features/    dashboard, lists, products, calendar, purchases, settings
src/sync/        optional Supabase sync (auth, engine, status UI)
api/             Vercel functions (check-price, link-preview)
src/shared/      storage layer, UI primitives, test helpers
src/app/         entry point, shell, routing, theme tokens (index.css)
e2e/             Playwright specs
docs/            status, roadmap, requirements, architecture, design, decisions
```

Design tokens are in [docs/DESIGN.md](docs/DESIGN.md); architecture is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md); decisions (including provisional ones awaiting owner review) are in [docs/DECISIONS.md](docs/DECISIONS.md). Project instructions are in [CLAUDE.md](CLAUDE.md).

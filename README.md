# Snag

_Know when to snag it._

Snag is a mobile-first shopping intelligence and gift-planning web app: shopping lists, manual price tracking, buy/wait recommendations, a shopping calendar, and purchase and budget tracking. It is in early development; only a placeholder screen exists so far. See [docs/PRODUCT_REQUIREMENTS.md](docs/PRODUCT_REQUIREMENTS.md) for scope and [docs/ROADMAP.md](docs/ROADMAP.md) for progress.

## Requirements

Node.js 22.12 or newer (jsdom 29 and Vitest 5 need it) and npm.

## Install

```sh
npm install
```

## Run

```sh
npm run dev      # start the dev server
npm run build    # typecheck and build for production
```

## Test and check

```sh
npm test               # unit and component tests (Vitest)
npm run typecheck      # TypeScript
npm run lint           # ESLint
npm run format:check   # Prettier (npm run format to fix)
```

## Project docs

Project instructions are in [CLAUDE.md](CLAUDE.md); architecture and decisions are in `docs/`.

# Design — Snag

_Last updated: 2026-11-19. Source of truth for visual tokens. Components use tokens only; no one-off values._

## Brief

A curated boutique that is also a calm money tool. Warm, quiet, confident. Not a SaaS dashboard. Mobile-first at 390px. Shopper's-side copy: plain and warm.

## Design plan (frontend-design plan step)

**Subject and job:** a person planning gifts and purchases (first user: Christmas 2026). The primary job is to answer "should I buy this now?" and "where do I stand against budget?" at a glance.

**Memorable element (the one place boldness is spent):** the recommendation verdict. Each product card leads with a serif title and a quiet status chip (icon plus label); a BUY NOW state change gets the single motion moment. Everything else stays disciplined and hairline-quiet.

**Layout concept:** left-aligned throughout (no centered hero). Mobile: single column, product "tickets" separated by hairlines, bottom tab bar. Desktop: 240px sidebar, content column capped at about 72ch for reading and 1100px for grids.

```
390px                          1280px
+------------------+           +-------+--------------------------+
| Title (serif)    |           | Snag  | Title (serif)            |
| ---------------- |           | Home  | ------------------------ |
| [img] Item  $145 |           | Lists | [img] Item   [card] ...  |
|       chip       |           | Cal.  |       chip               |
| ---------------- |           | Buys  |                          |
| [img] Item  $68  |           | Sett. |                          |
+------------------+           +-------+--------------------------+
| Home Lists Cal.. |
+------------------+
```

**Review against the brief (what changed):**

- The brief's palette (warm paper, serif titles, deep green) overlaps the common "cream plus serif plus warm accent" default. Kept because the brief pins it exactly. Differentiated by: green (not terracotta) accent, no eyebrow labels, no cards-in-cards, hairlines instead of shadows, left-aligned editorial layout, and status communicated by icon plus label rather than color blocks.
- A big-number-plus-label KPI tile row was the default dashboard treatment. Replaced with a prose-first "where you stand" summary (a sentence with tabular figures) and a single budget progress line, with plain lists below.

## Colors (starting hexes from the brief, verified by measurement)

Ratios computed with the WCAG 2.x relative-luminance formula (script run 2026-11-19). AA needs 4.5:1 for text, 3:1 for UI components and large text.

| Token | Light | Dark |
|-------|-------|------|
| `paper` (page) | #FAF6F0 | #171411 |
| `surface` | #FFFFFF | #211D19 |
| `ink` | #1F1B16 | #F2ECE3 |
| `muted` | #6B6358 | #A89F92 |
| `line` (hairline, decorative) | #E7DFD3 | #34302A |
| `line-strong` (input and control borders) | #8A8072 | #6F675B |
| `accent` | #2F5D50 | #7FB39F |
| `on-accent` | #FFFFFF | #10201A |

Contrast results:

| Pair | Light | Dark |
|------|-------|------|
| ink on paper | 15.90 | 15.62 |
| ink on surface | 17.12 | 14.26 |
| muted on paper | 5.49 | 7.02 |
| muted on surface | 5.91 | 6.41 |
| accent on paper | 6.96 | 7.73 |
| accent on surface | 7.49 | 7.06 |
| on-accent on accent | 7.49 | 7.12 |
| line-strong on paper (UI 3:1) | 3.60 | 3.29 |
| `line` on paper | 1.23 | n/a |

`line` is decorative only (card and divider hairlines); controls use `line-strong`. All text pairs pass AA.

### Status (icon plus label, never color alone)

| Status | Icon | Light text on tint | Ratio | Dark text on tint | Ratio |
|--------|------|--------------------|-------|-------------------|-------|
| BUY NOW | check circle | #245044 on #E3EFE9 | 7.71 | #9FD0BC on #1F2E28 | 8.26 |
| CONSIDER | scale / minus circle | #7A4E00 on #FBEFD2 | 6.30 | #E8BE6A on #33290F | 8.20 |
| WAIT | clock | #9A3324 on #FAE6E1 | 6.08 | #F0A593 on #3A211B | 7.44 |
| UNKNOWN | help circle | #5A554D on #ECE8E1 | 6.05 | #B5ACA0 on #2B2722 | 6.62 |

Labels render in sentence case in the UI ("Buy now", "Consider", "Wait", "Unknown"); the enum values in code are `BUY_NOW`, `CONSIDER`, `WAIT`, `UNKNOWN`.

## Type

- **Serif (page and card titles):** Newsreader Variable (OFL), via `@fontsource-variable/newsreader`.
- **Sans (UI and body):** Instrument Sans Variable (OFL), via `@fontsource-variable/instrument-sans`. Money uses `font-variant-numeric: tabular-nums`.
- Sentence case everywhere; no all-caps eyebrows. Body line length under 75 characters.
- One scale, defined as Tailwind theme tokens (rem, 1.2 ratio, rounded):

| Token | Size / line-height | Use |
|-------|--------------------|-----|
| `text-xs` | 0.8125rem / 1.25 | captions, chip labels |
| `text-sm` | 0.9375rem / 1.4 | secondary text, controls |
| `text-base` | 1.0625rem / 1.55 | body |
| `text-lg` | 1.25rem / 1.35 | card titles (serif) |
| `text-xl` | 1.5rem / 1.25 | section titles (serif) |
| `text-2xl` | 2rem / 1.15 | page titles (serif) |
| `text-3xl` | 2.5rem / 1.1 | summary figures (serif, tabular) |

## Shape, spacing, motion

- Radius: cards 12px (`rounded-card`), controls 8px (`rounded-control`), chips full.
- Hairline borders over shadows. One soft shadow token (`shadow-soft`) for overlays only. No gradients, no blobs.
- Spacing: Tailwind 4px base scale; page gutter 16px on mobile (plus safe-area insets), 32px on desktop. Touch targets at least 44px.
- Motion: restrained. Theme and hover transitions 150ms. One meaningful moment: when a product becomes BUY NOW, its chip does a single short scale-and-fade settle (240ms). All motion is disabled under `prefers-reduced-motion`.
- Focus: a 2px `accent` ring with 2px offset on every interactive element.

## Layout rules

- Under 1024px: bottom tab bar (five tabs, 56px plus safe-area inset). From 1024px: left sidebar.
- No horizontal overflow at 390px. Long titles wrap; money never wraps.
- Light and dark follow the system by default; a manual override (system / light / dark) lives in Settings and persists via the storage layer.

## Copy

Shopper's side, plain, warm. Empty states invite an action ("Nothing here yet. Add the first thing you're eyeing."). Errors say what happened and what to do. An action keeps one name through a flow.

## Interaction notes (added 2026-11-20)

- Suggested target card: bordered surface, serif amount, the reason in muted text, and the words "Suggestion" and "A starting point only. It is not a prediction of any sale." Primary action "Use this"; "Dismiss" only when it was asked for.
- Focus: when a pressed button is replaced by other controls, focus moves to the replacement (see ARCHITECTURE Testing). Long unbroken text wraps (`overflow-wrap`) and grid or flex children that hold text use `min-w-0` or `grid-cols-1` so a page never scrolls sideways.
- Calendar day cells run edge to edge on a phone, so the seven columns are at least 44px wide from 320px up.

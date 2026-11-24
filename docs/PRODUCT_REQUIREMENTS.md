# Product Requirements — Snag

_Last updated: 2026-11-18_

**Tagline:** Know when to snag it.

Snag is a premium, mobile-first shopping intelligence and gift-planning web app. It helps users manage shopping lists, track product prices, identify good buying opportunities, schedule shopping tasks, manage purchases, and stay within budget.

The initial user is the repo owner and the initial list is their Christmas 2026 gift list. Snag must also support general-purpose year-round shopping: birthdays, anniversaries, holidays, and personal wishlists.

## MVP Features

1. Responsive Home: today's tasks, shopping decisions (buy now, items missing a price or target), the agenda for the selected day and the shopping calendar, all on one page (the Calendar tab no longer exists). Purchase information is not on Home. "Where you stand" (on the Purchases tab only) leads with **Spent** (total paid including entered tax and shipping) and **Saved** (reference minus price paid across purchased items that have a reference price; item prices only; a net overspend is shown as "Over reference"; items without a reference price are counted in a note). Below it, a table that adds up: remaining items at full price, minus planned savings (reference minus target where the target is below the reference), equals **To go**. Items with no target count at full price and items with no reference price are left out, each with a note giving how many. With no purchases it shows $0 spent, $0 saved and a friendly line.
2. Shopping lists with products, images, retailer links (shown as "View at <retailer>" on cards and the item page, http/https only; "Add link" when missing), colors, sizes, prices.
3. Manual price entry with recorded observation dates.
4. Configurable BUY NOW / CONSIDER / WAIT / UNKNOWN recommendations.
5. Interactive shopping calendar and daily task checklist (on Home).
6. Actual purchase tracking, including taxes and shipping. A purchase records the **price paid** (after any discount, typed by the owner, required, never pre-filled), optional tax and shipping, the date, an optional return deadline, retailer and note. Total paid = price paid + tax + shipping. There is no discount field: the saving is calculated as the product's reference price minus the price paid and shown live on the form ("You saved $20.00 compared to the $88.00 reference price", "$4.00 over the ... reference price", or "No reference price set, so savings can't be calculated").
7. Reliable browser-based persistence.
8. Light and dark mode.
9. JSON import and export.
10. Responsive mobile and desktop interfaces.

- **Suggested target** (added 2026-11-20): on the item form and item page, a labelled "Suggestion" for the buy target: reference price minus a percentage (setting, default 20, whole number 1 to 90), with the reason. With 3 or more price observations it also shows the lowest price seen, as information only. Shown when the target is empty, or when the owner presses "Suggest a target"; "Use this" is the only way it applies, and it never overrides a target the owner set. It is not a prediction of any sale.

## Not in MVP (future)

Automated price scraping, AI price prediction, push notifications, accounts, external shopping integrations, cross-device sync (planned Supabase migration).

## Rules

- Never fabricate live retailer prices or guaranteed sale dates.
- Distinguish: **reference price**, **observed price** (dated, historical, never overwritten), **projected sale target**, **actual purchase total**.
- Seed prices below are historical planning prices, not verified live prices. The two Revice reference prices were corrected on 2026-11-20 (owner-entered) from the sale prices ($68.00, $34.00) to the regular prices.

## Design Standards

Minimal, polished, consumer-grade. Mobile-first, beautiful product cards, consistent typography, clear hierarchy, comfortable touch targets, tasteful animation, responsive navigation, accessible controls, light/dark themes, excellent empty/loading/error states. Avoid generic dashboard templates, heavy gradients, crowding, and decoration for its own sake. Must work well on mobile Safari and desktop browsers.

## Seed Dataset — Christmas 2026

Use exact variants. Nordstrom is the preferred UGG retailer. The app must eventually initialize with these seven items.

| # | Item | Variant | Retailer | Reference | Target | Status |
|---|------|---------|----------|-----------|--------|--------|
| 0 | Supreme Fleece Backpack | — | — | $100.00 | — | Purchased, $100 paid |
| 1 | UGG Classic Ultra Mini Platform | Chestnut, women's 7 | Nordstrom (preferred) | $174.95 | $145 | Unpurchased |
| 2 | Aritzia Cozy Sweatfleece MEGA Fit Hoodie | Heather Chrome, Small | Aritzia | — (unconfirmed) | — | Purchased, price paid not recorded (2026-11-23; it was the Perfect Fit hoodie at $85.00 / $68 until then) |
| 3 | SKIMS Cotton Fleece Long Short | Light Heather Grey, Small | — | $68.00 | $54 | Unpurchased |
| 4 | KAYALI Yum Boujee Marshmallow \| 81 | 3.4 oz / 100 mL | — | $150.00 | $120 | Unpurchased |
| 5 | Revice TLC Jeans | Optical White, size 26 | — | $88.00 | $55 | Unpurchased |
| 6 | Revice Westside Tank | Oakland, size unknown | — | $38.00 | $29 | Unpurchased |

Expected totals (use as test fixtures; integer cents):

- Total at reference prices, incl. backpack, excl. the hoodie (no reference price): **$618.95** (61895)
- Remaining purchase estimate, excl. tax and shipping: **$518.95** (51895)
- Target-price total, incl. backpack: **$503.00** (50300)
- Spent: **$100.00** (the hoodie's price paid is unknown and adds nothing)

## Budget, Purchases and lists (added 2026-11-20)

- **Budget:** one global budget. With none set, an automatic budget is used: the full reference price of every non-skipped item, derived each time and never stored, labelled "Budget (automatic)" with a link to set a real one. Items with no reference price are left out and counted. A budget you set always replaces it.
- **Purchases tab:** Returns closing soon (14 days), then Where you stand (budget, room left, Spent, Saved, the to-go table), then the purchase records.
- **A list's page:** Spent and Saved for that list only (same rules as the app-wide figures), and purchased items shown as cards with what was paid ("Paid $68.00", "Saved $20.00 vs $88.00" or "$4.00 over the reference price", the purchase date), without targets or recommendations.
- **Product images:** an item with a retailer link and no image gets its picture automatically (the page's Open Graph image, through one small server function), when the link is added or changed and once per item per session when shown; a "Find image" button and the manual image field remain; an image you entered is never overwritten; failures are quiet and the item keeps its letter tile. Retailers may block this.

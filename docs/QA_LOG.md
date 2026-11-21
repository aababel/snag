# QA Log

Dated, honest record of what was checked and the result. Newest first.

## 2026-11-20 — Task 1: visual QA matrix

**Method.** An automated audit script drove Edge through Playwright (dev server, fresh seed) at widths 320, 390, 430, 768 and 1280 in light and dark, on 14 pages/states (140 page loads per run). It checked: horizontal overflow, elements past the viewport, tap targets under 44px, broken images, clipped text, and the bottom nav covering content when scrolled to the bottom. The Playwright MCP was available and was used for screenshots of the items the previous session did not view. The audit is a DOM measurement, not a human look; screenshots covered only the cases listed below.

| Page or state | Widths x themes | Result |
|---|---|---|
| Home, Lists, List, Calendar, Settings, Not found, Item not found | 320/390/430/768/1280 x light/dark | No overflow, no nav overlap, no broken images |
| Item page with link; purchased item page (no link); new-item item page (no target) | same | Same |
| New item form with suggestion; edit form with target set; item page after "Suggest a target" | same | Same |
| Purchases | same | Purchased-item link was 20px tall: **fixed** (see below) |
| Calendar day buttons | 320 only | 40px wide (7 columns in 288px). **Not fixed**: cannot reach 44px at 320 without horizontal scroll; height is 56px; at 390 and wider they are 44px or more. Accepted, noted |
| Item page header link "View at revicedenim.com" | 320 | Text was clipped by 4px (truncate): **fixed** (now wraps) |

False positives from the audit, confirmed by reading the code: the visually hidden "Skip to content" link and the hidden "Theme" legend (intentional screen-reader-only text), and the theme radios (13px inputs inside 44px labels).

**Screenshots viewed (MCP):** 390 dark item page with the suggestion card open (OK); 390 light item page of a purchased item with no link (found the empty-history defect below). Earlier sessions viewed the add-item form at 390 light and dark and 1280 dark, and the item page at 1280 light. Not viewed by eye: 1280 light add-item form, 768 anything, 320 anything (covered by the DOM audit only).

**Bugs found and fixed**
1. Purchases page: product name link only 20px tall. Regression: `e2e/layout.spec.ts` "purchase links are comfortable tap targets" (failed at 20px before the fix).
2. Item page: a purchased or skipped item with no price history showed an empty chart and "add it below" with no form below. Now the chart is hidden until there is history and the text says "No prices were recorded for this item." Regression: `suggestedTarget.test.tsx` "item page empty price history" (failed before the fix).
3. Retailer link text clipped at 320. Now wraps.

**Added guard:** `e2e/layout.spec.ts` checks for horizontal overflow at 320 and 390 on nine routes.

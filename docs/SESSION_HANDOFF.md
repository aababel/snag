# Session Handoff

_Overwritten each session. Written 2026-11-23 after the autonomous auto-price-check session._

## State

Branch `feat/auto-price-check` (based on `fix/link-preview-runtime`, which holds the Vercel import fix not yet on `main`). Commits: hoodie correction (schema 5); `/api/check-price`; schema 6 domain and recommendation changes; Check price and Check all UI; e2e and docs. Typecheck, lint, format, 941 unit tests, build and 128 e2e runs passed locally.

## Owner to do

- **Aritzia hoodie price paid (and date):** the seed now has it bought with the amount unknown. Your phone's data is unchanged (storage does not sync); if you want it recorded there, it is already purchased on the phone. There is no edit-purchase feature, so to fill in the amount on any device, undo the purchase and record it again.
- Merge the PR, then on the deployed site try Check price on one item. Real stores may block Vercel's addresses (the one real check ran from a laptop: Revice worked, Nordstrom and SKIMS gave no readable price, Sephora blocked).
- Consider setting `PRICE_CHECK_ALLOWED_HOSTS` in Vercel.
- The Aritzia MEGA Fit has no link, reference price or target in the seed (none were given).

## Not verified

- The function on Vercel (never deployed from here); real iPhone Safari.
- A dev server may still be running on port 5173 from the visual check.

## Next step before Black Friday morning

Deploy, run Check all once on the live site, and enter by hand the prices for stores that fail (Nordstrom, SKIMS, Sephora). Set targets you actually want; the seed targets are placeholders.

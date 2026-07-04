# Downshift Home Discovery

This Vite + React app stays intentionally scoped to product discovery, not storefront mechanics. The second pass turns the catalog into a more helpful search surface: natural-language filters, predictive suggestions, forgiving ranking, visible controls, and related fallbacks when exact matches disappear.

## What Changed

- Added an autocomplete dropdown that updates as the user types.
- Suggestions now come from titles, categories, brands, tags/materials, starter queries, and recent searches stored in `localStorage`.
- Added smooth auto-scroll into the Results section after search, suggestion selection, category changes, sorting, or filter updates.
- Added visible filters for price min/max, minimum rating, minimum reviews, and in-stock only.
- Expanded sort options to best match, price low/high, highest rated, and most reviewed.
- Reworked ranking so title and product-type matches lead, with tags/materials, category, brand, description, price intent, rating, reviews, and stock layered in after that.
- Added natural-language parsing for phrases like `lamp under 100`, `lamp between 100 and 300`, `4 star lamp`, and `at least 1000 reviews`.
- Added category mismatch handling and related-result fallbacks so the page does not dead-end when a query mostly belongs elsewhere.
- Added broken-image fallback handling so unreliable source images resolve to neutral category placeholders instead of browser error icons.

## How Search Ranking Works

The search model is heuristic and explainable:

1. Query parsing removes filter language and intent words first.
2. Remaining terms become concept groups, with light synonym expansion such as:
   - `light` ↔ `lamp`
   - `tray` ↔ `serving tray`
   - `bin` ↔ `basket` / `crate`
   - `art` ↔ `wall art`
3. Each item is scored across title, tags, category, brand, and description.
4. Title matches are the strongest signal, especially when all product terms appear in the title.
5. Tags/materials are strong secondary signals.
6. Category and brand help route the query when the title is not a direct hit.
7. Description only nudges ranking and does not dominate.
8. Rating, review count, and stock act as tie-breakers unless the query asks for “best”, “popular”, or “highly rated”, in which case they receive heavier weighting.
9. “Cheap” and “budget” bias lower-priced items upward; “expensive” biases toward higher-priced items.

## How Natural-Language Filters Work

The parser extracts structured filters from phrases inside the search box:

- `under 100`, `below $100` → `maxPrice`
- `between 100 and 300` → `minPrice` + `maxPrice`
- `over 1000` → `minPrice`
- `4 star lamp`, `lamp 4.5 stars` → `minRating`
- `at least 1000 reviews`, `lamp with 1000 reviews` → `minReviews`

These parsed filters combine with the visible UI filters. The app applies the stricter rule when both are present, so typed filters and visible filters stay consistent instead of competing.

## How Suggestions Work

The suggestion menu appears under the search box and updates with each keystroke.

Sources:

- product titles
- categories
- brands
- tags/materials
- recent searches from `localStorage`
- starter searches like `oak lamp`, `kitchen under $100`, and `lamp 4 stars`

Each suggestion carries a small label like `title match`, `category`, `material`, `brand`, `recent search`, or `recommended`.

## What Happens When Exact Matches Are Empty

The app never stops at a dead-end empty state.

- If the current category is too narrow, it keeps that chip selected and shows a message like:
  - `No exact Outdoor matches for "oak lamp".`
  - `Showing related results from Lighting and Office.`
- It also offers clickable category recovery actions such as `View Lighting results` or `Clear Outdoor filter`.
- If no exact matches exist anywhere, the app falls back to the closest related products using partial term matches, category hints, material/tag overlap, and browse quality.
- If strict filters wipe everything out, the app explains that it is showing the nearest related products outside the strictest filter set and suggests clearing filters.

## Tradeoff

This version uses heuristic client-side search because it is fast, inspectable, and easy to reason about in a take-home setting. In production I would still add typo tolerance, behavioral analytics, richer synonym management, query logging, and likely a dedicated search backend once relevance tuning moved beyond explainable heuristics.

## Local Development

```bash
npm install
npm run dev
```

## Validation

```bash
npm run lint
npm run build
```

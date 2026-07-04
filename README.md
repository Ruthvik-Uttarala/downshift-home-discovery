# Downshift Home Discovery

This is a focused Vite + React product discovery page built around search and browse quality, not storefront flows. The latest pass tightens the UX so the app behaves more like a search product: compact controls at the top, live results immediately underneath, smaller autocomplete, and no forced scrolling after interactions.

## What Changed

- Removed the large hero and metric cards.
- Replaced the stacked control cards with one compact search console that holds search, sort, category chips, price, rating, review, stock, and clear actions in one surface.
- Kept results visible near the top of the page so users can see changes naturally instead of being scrolled around.
- Removed all `scrollIntoView` behavior from search, suggestions, filters, sort, category changes, and clear actions.
- Tightened autocomplete so it feels lighter and closes cleanly on `Escape`, outside click, blur, clear, and suggestion selection.
- Moved the explanatory product notes to a short footer under the results list.

## How Search Ranking Works

The ranking is heuristic and explainable:

1. The query parser removes filter phrases and intent words first.
2. Remaining terms become concept groups with light synonym expansion such as `light` ↔ `lamp`, `bin` ↔ `basket` / `crate`, and `art` ↔ `wall art`.
3. Each item is scored across title, tags, category, brand, and description.
4. Exact and strong title matches win first.
5. Tags and materials are strong secondary signals.
6. Category and brand help route the query when the title is not a direct hit.
7. Description is a weak signal only.
8. Rating, reviews, and stock mostly break ties unless the query asks for `best`, `popular`, or `highly rated`.
9. `cheap` / `budget` bias toward lower price, while `expensive` biases toward higher price.

## How Natural-Language Filters Work

The search box extracts structured filters from phrases like:

- `lamp under 300`
- `lamp between 100 and 300`
- `lamp 4 stars`
- `lamp 4.5 stars 1000 reviews`
- `at least 1000 reviews`

Typed filters combine with the visible UI filters. When both exist, the stricter rule wins so the search box and the filter controls stay aligned.

## How Suggestions Work

Autocomplete updates on every keystroke and pulls from:

- product titles
- categories
- brands
- tags and materials
- starter searches such as `oak lamp` and `kitchen under $100`
- recent searches stored in `localStorage`

When the input is empty and focused, the dropdown shows recent searches plus a few useful starters. Each suggestion carries a small label like `recent`, `category`, `title`, `brand`, `material`, or `recommended`.

## What Happens When Exact Matches Are Empty

The page does not dead-end:

- If the active category is too narrow, it keeps that category selected and explains where better matches exist.
- It offers recovery actions such as `View Lighting results` or `Clear Outdoor filter`.
- If strict filters remove everything, it falls back to the closest related products and says so clearly.
- If no exact matches exist anywhere, it uses related ranking and browse quality to surface the nearest useful products instead of random items.

## Tradeoff

This version uses client-side heuristic search because it is fast, transparent, and easy to reason about in a take-home setting. In production, I would add typo tolerance, behavioral analytics, richer synonym management, and likely a dedicated search backend once relevance tuning moved beyond explainable heuristics.

## Next Steps

- Add typo tolerance and fuzzy matching for misspellings.
- Use search analytics and clickthrough data to tune ranking.
- Expand synonym coverage from real query logs instead of a fixed hand-built set.
- Consider a dedicated search service if catalog size or relevance complexity grows.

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

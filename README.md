# Downshift Home Discovery

A focused React discovery page for the Downshift founding engineer take-home. It intentionally stays narrow: one polished catalog surface centered on finding the right item quickly, not building a full commerce flow.

## What I Built

- Replaced the default Vite starter with a responsive home-goods discovery page.
- Downloaded the provided catalog to `public/items.json` and load it client-side.
- Added search, category chips, best-match ranking, price sorting, and product cards.
- Normalized messy catalog fields so UI output stays clean even when source data does not.
- Added graceful fallbacks for missing image, price, rating, description, and text formatting issues.
- Limited initial result volume with a simple "Show 24 more" flow so a 4,000-item catalog remains scannable.

## Decisions And Why

- Kept the app as a single-page browse experience because the prompt asked for product discovery, not a store.
- Treated search quality as the main product decision. Exact title matches rank highest, then brand/category/tag matches, then broader token matches, with ratings/review depth/in-stock state used as a tie-breaker.
- Normalized catalog text on ingest. This fixes issues like extra whitespace, all-caps titles, lowercase titles, and missing descriptions before ranking or rendering.
- Used a restrained warm visual system with a serif display stack and simple cards so the page feels more like home-goods merchandising than a generic SaaS dashboard.
- Chose client-side ranking/filtering because the dataset is small enough for a take-home and it keeps the implementation easy to inspect.

## Search Approach

The ranking logic:

1. Requires every query token to match at least one searchable field so unrelated items stay out.
2. Gives the biggest boosts to exact title, brand, category, and tag matches.
3. Adds smaller boosts for partial token matches in title, brand, category, tags, and description.
4. Uses a browse score based on stock, rating, and review volume to break ties and improve default ordering when no search is active.

## One Tradeoff

I kept search client-side instead of building a server-backed index. That is the right tradeoff for speed and reviewability here, but for a real production catalog I would move ranking into a dedicated search layer once synonym handling, typo tolerance, and analytics mattered.

## Next Steps

- Add typo tolerance and synonym expansion for material and product-type queries.
- Track zero-result searches and chip usage to refine ranking with real behavior.
- Introduce lightweight detail views or saved collections once browse patterns are clear.
- Add tests around ranking edge cases and field normalization.

## Local Development

```bash
npm install
npm run dev
```

## Validation

```bash
npm run build
npm run lint
```

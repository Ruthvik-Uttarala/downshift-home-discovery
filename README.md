# Downshift Home Discovery

A small product discovery page for a home-goods catalog of roughly 4,000 items.

The goal is simple: help someone search, browse, and recover when their query is imperfect. I kept the product surface intentionally narrow and spent most of the effort on the search behavior, ranking, filtering, and empty-state recovery.

**Live app:** https://downshift-home-discovery-uttarala-ruthvik.vercel.app  
**Walkthrough:** https://www.loom.com/share/96315e119bc8458480359867e88f7805?t=3

---

## What I Built

This is a Vite + React app with a compact search-first interface.

The page supports:

- keyword search across product title, brand, category, tags, and description
- autocomplete suggestions while typing
- recent searches stored locally in the browser
- category browsing
- sorting by relevance, price, rating, and review count
- filters for price, rating, reviews, and stock
- natural-language queries like `lamp under 300` or `lamp 4 stars 1000 reviews`
- related results when the exact search or active category is too narrow
- graceful placeholders for missing or broken product images

I avoided storefront features like carts, checkout, auth, or product detail pages because the core problem here is discovery, not commerce flow.

---

## Product Decisions

### Search Comes First

The first decision was to make search the primary action and browsing the secondary action.

For this kind of catalog, users may arrive with different levels of intent:

- “I know exactly what I want”: `oak lamp`
- “I know the constraint”: `lamp under 300`
- “I care about trust”: `4 stars 1000 reviews`
- “I am browsing a room or category”: `kitchen`, `lighting`, `storage`

The interface is built around those patterns instead of asking the user to understand the catalog structure first.

### Results Should Stay Visible

I kept the controls compact so the results are visible quickly. Earlier layouts with larger intro copy and stacked filters made the page feel more like a landing page than a search product.

The final layout keeps the top simple: a sticky Downshift header, one search surface, compact controls, and results directly underneath.

### No Dead Ends

A strict search can be technically correct and still feel bad.

If a user searches `oak lamp` inside `Outdoor`, returning only “no results” is not helpful. The app now keeps the selected category visible, but points the user toward better matching categories like Lighting or Office and shows related results.

That recovery behavior matters because users often search from the wrong starting point.

---

## How Ranking Works

The ranking is intentionally heuristic and explainable.

Each product is normalized and scored across:

- **title**
- **tags**
- **category**
- **brand**
- **description**
- **price**
- **rating**
- **review count**
- **stock**

The weighting is based on how reliable each field is for intent:

1. **Title and product type** are the strongest signals.
2. **Tags and materials** are strong secondary signals.
3. **Category and brand** help route broader searches.
4. **Description** is useful, but weaker because it can introduce noise.
5. **Rating, reviews, and stock** mostly break ties unless the query asks for quality or popularity.

For example, `oak lamp` should rank actual oak lamps above unrelated oak products or unrelated lamps. A query like `best oak lamp` should still search for oak lamps, but give more weight to rating and review count.

---

## Natural-Language Filters

The search box can extract simple structured filters from plain English.

Examples:

```txt
lamp under 300
lamp between 100 and 300
lamp 4 stars
lamp 4.5 stars 1000 reviews
at least 1000 reviews
cheap storage
best oak lamp

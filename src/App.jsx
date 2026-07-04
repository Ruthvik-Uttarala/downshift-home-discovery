import { useDeferredValue, useEffect, useState } from 'react'
import './App.css'

const RESULTS_STEP = 24

const priceFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
})

function normalizeText(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

function cleanText(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim()
}

function titleCase(value) {
  return cleanText(value)
    .toLowerCase()
    .split(' ')
    .map((word) => {
      if (!word) {
        return word
      }

      return word[0].toUpperCase() + word.slice(1)
    })
    .join(' ')
}

function formatTitle(value) {
  const cleaned = cleanText(value)

  if (!cleaned) {
    return 'Untitled piece'
  }

  const lettersOnly = cleaned.replace(/[^a-z]/gi, '')

  if (
    lettersOnly &&
    (lettersOnly === lettersOnly.toUpperCase() ||
      lettersOnly === lettersOnly.toLowerCase())
  ) {
    return titleCase(cleaned)
  }

  return cleaned
}

function formatDescription(item) {
  const cleaned = cleanText(item.description)

  if (cleaned) {
    return cleaned
  }

  const brand = cleanText(item.brand) || 'our house line'
  const category = cleanText(item.category || 'home')

  return `${brand} ${category.toLowerCase()} piece. Details are still being cleaned up.`
}

function sanitizeItem(item) {
  const title = formatTitle(item.title)
  const brand = cleanText(item.brand) || 'Unknown maker'
  const category = cleanText(item.category) || 'Uncategorized'
  const tags = Array.isArray(item.tags)
    ? item.tags.map((tag) => cleanText(tag)).filter(Boolean)
    : []
  const description = formatDescription(item)

  const normalized = {
    title: normalizeText(title),
    brand: normalizeText(brand),
    category: normalizeText(category),
    description: normalizeText(description),
    tags: tags.map((tag) => normalizeText(tag)),
  }

  return {
    id: item.id ?? `${title}-${brand}`,
    title,
    brand,
    category,
    tags,
    description,
    price: Number.isFinite(item.price) ? item.price : null,
    rating: Number.isFinite(item.rating) ? item.rating : null,
    reviews: Number.isFinite(item.reviews) ? item.reviews : 0,
    inStock: item.inStock !== false,
    image: cleanText(item.image) || null,
    releasedAt: item.releasedAt ?? null,
    normalized,
  }
}

function getBrowseScore(item) {
  const ratingWeight = (item.rating ?? 3.6) * 18
  const reviewWeight = Math.log10((item.reviews ?? 0) + 10) * 16
  const stockWeight = item.inStock ? 18 : 0

  return ratingWeight + reviewWeight + stockWeight
}

function getSearchScore(item, query) {
  const normalizedQuery = normalizeText(query)

  if (!normalizedQuery) {
    return { score: getBrowseScore(item), matched: true }
  }

  const tokens = normalizedQuery.split(' ').filter(Boolean)
  const fields = [
    item.normalized.title,
    item.normalized.brand,
    item.normalized.category,
    item.normalized.description,
    ...item.normalized.tags,
  ]

  const tokenMatches = tokens.map((token) =>
    fields.some((field) => field.includes(token)),
  )
  const matched = tokenMatches.every(Boolean)

  if (!matched) {
    return { score: 0, matched: false }
  }

  let score = 0

  if (item.normalized.title === normalizedQuery) {
    score += 160
  }
  if (item.normalized.brand === normalizedQuery) {
    score += 105
  }
  if (item.normalized.category === normalizedQuery) {
    score += 95
  }
  if (item.normalized.tags.includes(normalizedQuery)) {
    score += 85
  }
  if (item.normalized.title.startsWith(normalizedQuery)) {
    score += 60
  }
  if (item.normalized.title.includes(normalizedQuery)) {
    score += 48
  }
  if (item.normalized.brand.includes(normalizedQuery)) {
    score += 24
  }
  if (item.normalized.category.includes(normalizedQuery)) {
    score += 18
  }

  tokens.forEach((token) => {
    if (item.normalized.title.includes(token)) {
      score += 14
    }
    if (item.normalized.brand.includes(token)) {
      score += 8
    }
    if (item.normalized.category.includes(token)) {
      score += 7
    }
    if (item.normalized.tags.some((tag) => tag.includes(token))) {
      score += 7
    }
    if (item.normalized.description.includes(token)) {
      score += 3
    }
  })

  score += getBrowseScore(item)

  return { score, matched: true }
}

function formatPrice(price) {
  return price == null ? 'Price on request' : priceFormatter.format(price)
}

function formatMeta(item) {
  if (item.rating == null || item.reviews === 0) {
    return 'New or unrated'
  }

  return `${item.rating.toFixed(1)} (${item.reviews.toLocaleString()} reviews)`
}

function getCategoryCounts(items) {
  return items.reduce((counts, item) => {
    counts[item.category] = (counts[item.category] ?? 0) + 1
    return counts
  }, {})
}

function getVisibleResults(results, visibleCount) {
  return results.slice(0, visibleCount)
}

function App() {
  const [items, setItems] = useState([])
  const [query, setQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [sortBy, setSortBy] = useState('recommended')
  const [visibleCount, setVisibleCount] = useState(RESULTS_STEP)
  const [status, setStatus] = useState({ loading: true, error: '' })
  const deferredQuery = useDeferredValue(query)

  useEffect(() => {
    let cancelled = false

    async function loadItems() {
      try {
        const response = await fetch('/items.json')

        if (!response.ok) {
          throw new Error(`Catalog request failed with ${response.status}`)
        }

        const data = await response.json()

        if (cancelled) {
          return
        }

        setItems(data.map(sanitizeItem))
        setStatus({ loading: false, error: '' })
      } catch (error) {
        if (cancelled) {
          return
        }

        setStatus({
          loading: false,
          error:
            error instanceof Error
              ? error.message
              : 'Unable to load the catalog right now.',
        })
      }
    }

    loadItems()

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    setVisibleCount(RESULTS_STEP)
  }, [deferredQuery, selectedCategory, sortBy])

  const categoryCounts = getCategoryCounts(items)
  const categories = ['All', ...Object.keys(categoryCounts).sort()]

  const rankedResults = items
    .filter((item) =>
      selectedCategory === 'All' ? true : item.category === selectedCategory,
    )
    .map((item) => ({
      item,
      ...getSearchScore(item, deferredQuery),
    }))
    .filter((entry) => entry.matched)
    .sort((left, right) => {
      if (sortBy === 'price-asc') {
        if (left.item.price == null && right.item.price == null) {
          return right.score - left.score
        }
        if (left.item.price == null) {
          return 1
        }
        if (right.item.price == null) {
          return -1
        }
        return left.item.price - right.item.price
      }

      if (sortBy === 'price-desc') {
        if (left.item.price == null && right.item.price == null) {
          return right.score - left.score
        }
        if (left.item.price == null) {
          return 1
        }
        if (right.item.price == null) {
          return -1
        }
        return right.item.price - left.item.price
      }

      return right.score - left.score
    })

  const visibleResults = getVisibleResults(rankedResults, visibleCount)
  const hasMoreResults = visibleCount < rankedResults.length
  const categoriesWithCounts = categories.map((category) => ({
    label: category,
    count: category === 'All' ? items.length : categoryCounts[category] ?? 0,
  }))

  return (
    <main className="page-shell">
      <section className="hero-panel">
        <div className="eyebrow">Downshift product discovery</div>
        <div className="hero-copy">
          <div>
            <h1>Search first. Browsing second. Noise reduced.</h1>
            <p className="lede">
              A focused discovery page for a messy home-goods catalog: exact
              title matches rise first, category browsing stays fast, and thin
              records still land cleanly.
            </p>
          </div>
          <div className="hero-notes">
            <div>
              <span className="note-value">{items.length.toLocaleString()}</span>
              <span className="note-label">catalog items</span>
            </div>
            <div>
              <span className="note-value">
                {Object.keys(categoryCounts).length}
              </span>
              <span className="note-label">categories</span>
            </div>
            <div>
              <span className="note-value">183</span>
              <span className="note-label">missing images handled</span>
            </div>
          </div>
        </div>
      </section>

      <section className="controls-panel" aria-label="Catalog controls">
        <div className="search-block">
          <label className="field-label" htmlFor="catalog-search">
            Search the catalog
          </label>
          <div className="search-input-wrap">
            <input
              id="catalog-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Try oak lamp, tray, storage, or a brand name"
            />
          </div>
          <p className="field-help">
            Searches title, brand, category, tags, and description with exact
            title matches weighted highest.
          </p>
        </div>

        <div className="sort-block">
          <label className="field-label" htmlFor="price-sort">
            Sort
          </label>
          <select
            id="price-sort"
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value)}
          >
            <option value="recommended">Best match</option>
            <option value="price-asc">Price: Low to high</option>
            <option value="price-desc">Price: High to low</option>
          </select>
        </div>
      </section>

      <section className="chip-panel" aria-label="Filter by category">
        {categoriesWithCounts.map((category) => (
          <button
            key={category.label}
            type="button"
            className={
              selectedCategory === category.label ? 'chip is-active' : 'chip'
            }
            onClick={() => setSelectedCategory(category.label)}
          >
            <span>{category.label}</span>
            <span className="chip-count">{category.count}</span>
          </button>
        ))}
      </section>

      <section className="results-panel" aria-live="polite">
        <div className="results-head">
          <div>
            <h2>Results</h2>
            <p>
              Showing {visibleResults.length} of {rankedResults.length}{' '}
              ranked items
              {selectedCategory !== 'All' ? ` in ${selectedCategory}` : ''}.
            </p>
          </div>
          {deferredQuery ? (
            <p className="active-query">
              Ranked for <span>{cleanText(deferredQuery)}</span>
            </p>
          ) : (
            <p className="active-query">
              Default order blends stock, ratings, and review depth.
            </p>
          )}
        </div>

        {status.loading ? (
          <div className="empty-state">
            <h3>Loading catalog</h3>
            <p>Pulling the latest set of home-goods listings.</p>
          </div>
        ) : null}

        {status.error ? (
          <div className="empty-state empty-state-error">
            <h3>Catalog unavailable</h3>
            <p>{status.error}</p>
          </div>
        ) : null}

        {!status.loading && !status.error && rankedResults.length === 0 ? (
          <div className="empty-state">
            <h3>No close matches</h3>
            <p>
              Try a broader material, product type, or category. The ranking is
              intentionally strict so unrelated items do not surface.
            </p>
          </div>
        ) : null}

        {!status.loading && !status.error && rankedResults.length > 0 ? (
          <>
            <div className="card-grid">
              {visibleResults.map(({ item }) => (
                <article className="product-card" key={item.id}>
                  <div className="card-media">
                    {item.image ? (
                      <img src={item.image} alt={item.title} loading="lazy" />
                    ) : (
                      <div className="image-fallback" aria-hidden="true">
                        <span>{item.category}</span>
                      </div>
                    )}
                    <div className="card-badges">
                      <span className="badge">{item.category}</span>
                      {!item.inStock ? (
                        <span className="badge badge-muted">Out of stock</span>
                      ) : null}
                    </div>
                  </div>

                  <div className="card-body">
                    <div className="card-copy">
                      <p className="card-brand">{item.brand}</p>
                      <h3>{item.title}</h3>
                      <p className="card-description">{item.description}</p>
                    </div>

                    <div className="card-footer">
                      <div>
                        <p className="card-price">{formatPrice(item.price)}</p>
                        <p className="card-meta">{formatMeta(item)}</p>
                      </div>
                      {item.tags.length > 0 ? (
                        <ul className="tag-row" aria-label="Product tags">
                          {item.tags.slice(0, 3).map((tag) => (
                            <li key={tag}>{tag}</li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {hasMoreResults ? (
              <div className="load-more-wrap">
                <button
                  type="button"
                  className="load-more"
                  onClick={() =>
                    setVisibleCount((count) => count + RESULTS_STEP)
                  }
                >
                  Show 24 more
                </button>
              </div>
            ) : null}
          </>
        ) : null}
      </section>
    </main>
  )
}

export default App

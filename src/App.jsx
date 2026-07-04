import { useDeferredValue, useEffect, useRef, useState } from 'react'
import './App.css'

const RESULTS_STEP = 24
const RECENT_SEARCH_LIMIT = 6
const RECENT_SEARCH_KEY = 'downshift-recent-searches'
const MAX_PRICE_REFERENCE = 1900

const priceFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
})

const starterSuggestions = [
  { value: 'oak lamp', label: 'recommended' },
  { value: 'storage basket', label: 'recommended' },
  { value: 'kitchen under $100', label: 'recommended' },
  { value: 'lamp 4 stars', label: 'recommended' },
  { value: 'at least 1000 reviews', label: 'recommended' },
  { value: 'best oak lamp', label: 'recommended' },
]

const materialTags = new Set([
  'bamboo',
  'brass',
  'ceramic',
  'glass',
  'leather',
  'linen',
  'marble',
  'matte',
  'oak',
  'rattan',
  'steel',
  'terracotta',
  'velvet',
  'walnut',
  'wool',
])

const queryCategoryHints = {
  art: ['Wall Art'],
  basket: ['Storage'],
  bath: ['Bath'],
  bin: ['Storage'],
  couch: ['Furniture'],
  crate: ['Storage'],
  desk: ['Office'],
  lamp: ['Lighting', 'Office'],
  light: ['Lighting'],
  mat: ['Bath'],
  office: ['Office'],
  outdoor: ['Outdoor'],
  sofa: ['Furniture'],
  storage: ['Storage'],
  tray: ['Kitchen', 'Office'],
}

const synonymGroups = [
  ['couch', 'sofa', 'loveseat'],
  ['mat', 'bath mat', 'doormat'],
  ['light', 'lamp'],
  ['desk', 'office', 'organizer', 'bookstand'],
  ['art', 'wall art', 'canvas', 'poster', 'triptych', 'framed print'],
  ['tray', 'serving tray', 'letter tray'],
  ['bin', 'basket', 'crate', 'storage basket'],
]

const synonymMap = synonymGroups.reduce((map, group) => {
  group.forEach((term) => {
    map[term] = group
  })
  return map
}, {})

const intentLabels = {
  budget: 'budget',
  cheap: 'budget',
  expensive: 'premium',
  best: 'best',
  top: 'best',
  popular: 'popular',
  'highly rated': 'highly rated',
}

function normalizeText(value) {
  return String(value ?? '')
    .replace(/[^a-z0-9.$\s-]/gi, ' ')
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
  const normalizedTags = tags.map((tag) => normalizeText(tag))
  const normalizedTitle = normalizeText(title)
  const normalizedBrand = normalizeText(brand)
  const normalizedCategory = normalizeText(category)
  const normalizedDescription = normalizeText(description)
  const tokenSource = [
    normalizedTitle,
    normalizedBrand,
    normalizedCategory,
    normalizedDescription,
    ...normalizedTags,
  ].join(' ')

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
    normalized: {
      title: normalizedTitle,
      brand: normalizedBrand,
      category: normalizedCategory,
      description: normalizedDescription,
      tags: normalizedTags,
      all: tokenSource,
    },
  }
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

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function containsTerm(text, term) {
  const normalizedText = normalizeText(text)
  const normalizedTerm = normalizeText(term)

  if (!normalizedText || !normalizedTerm) {
    return false
  }

  if (normalizedTerm.includes(' ')) {
    return normalizedText.includes(normalizedTerm)
  }

  return new RegExp(`\\b${escapeRegExp(normalizedTerm)}\\b`).test(normalizedText)
}

function tokenizeTerms(value) {
  return normalizeText(value)
    .replace(/[$]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
}

function removeMatch(text, matcher) {
  return text.replace(matcher, ' ').replace(/\s+/g, ' ').trim()
}

function parseSearchQuery(query) {
  let working = normalizeText(query)
  const intents = new Set()
  const intentTokens = new Set()
  let minPrice = null
  let maxPrice = null
  let minRating = null
  let minReviews = null

  const betweenPriceMatch = working.match(
    /\bbetween\s+\$?(\d+(?:\.\d+)?)\s+(?:and|to|-)\s+\$?(\d+(?:\.\d+)?)\b/,
  )

  if (betweenPriceMatch) {
    minPrice = Number.parseFloat(betweenPriceMatch[1])
    maxPrice = Number.parseFloat(betweenPriceMatch[2])
    working = removeMatch(working, betweenPriceMatch[0])
  }

  const reviewMatchers = [
    /\bat\s+least\s+(\d+)\s+reviews\b/,
    /\bwith\s+(\d+)\s+reviews\b/,
    /\b(\d+)\s+reviews\b/,
  ]

  reviewMatchers.forEach((matcher) => {
    const match = working.match(matcher)

    if (match) {
      minReviews = Math.max(minReviews ?? 0, Number.parseInt(match[1], 10))
      working = removeMatch(working, match[0])
    }
  })

  const ratingMatchers = [
    /\b(\d(?:\.\d)?)\s+stars?\b/,
    /\b(\d(?:\.\d)?)\s+star\b/,
  ]

  ratingMatchers.forEach((matcher) => {
    const match = working.match(matcher)

    if (match) {
      minRating = Math.max(minRating ?? 0, Number.parseFloat(match[1]))
      working = removeMatch(working, match[0])
    }
  })

  const maxPriceMatchers = [
    /\bunder\s+\$?(\d+(?:\.\d+)?)\b/,
    /\bbelow\s+\$?(\d+(?:\.\d+)?)\b/,
    /\bless\s+than\s+\$?(\d+(?:\.\d+)?)\b/,
  ]

  maxPriceMatchers.forEach((matcher) => {
    const match = working.match(matcher)

    if (match) {
      const nextValue = Number.parseFloat(match[1])
      maxPrice = maxPrice == null ? nextValue : Math.min(maxPrice, nextValue)
      working = removeMatch(working, match[0])
    }
  })

  const minPriceMatchers = [
    /\bover\s+\$?(\d+(?:\.\d+)?)\b/,
    /\babove\s+\$?(\d+(?:\.\d+)?)\b/,
    /\bmore\s+than\s+\$?(\d+(?:\.\d+)?)\b/,
  ]

  minPriceMatchers.forEach((matcher) => {
    const match = working.match(matcher)

    if (match) {
      const nextValue = Number.parseFloat(match[1])
      minPrice = minPrice == null ? nextValue : Math.max(minPrice, nextValue)
      working = removeMatch(working, match[0])
    }
  })

  if (/\b(cheap|budget)\b/.test(working)) {
    intents.add('cheap')
  }
  if (/\bexpensive\b/.test(working)) {
    intents.add('expensive')
  }
  if (/\b(best|top)\b/.test(working)) {
    intents.add('best')
  }
  if (/\bhighly rated\b/.test(working)) {
    intents.add('highly rated')
  }
  if (/\bpopular\b/.test(working)) {
    intents.add('popular')
  }

  ;[
    'cheap',
    'budget',
    'expensive',
    'best',
    'top',
    'highly rated',
    'popular',
  ].forEach((token) => {
    if (containsTerm(working, token)) {
      intentTokens.add(token)
      working = removeMatch(working, token)
    }
  })

  const stopWords = new Set([
    'and',
    'at',
    'for',
    'least',
    'more',
    'of',
    'than',
    'the',
    'to',
    'under',
    'with',
  ])

  const queryTerms = tokenizeTerms(working).filter(
    (token) => !stopWords.has(token) && !/^\d+(?:\.\d+)?$/.test(token),
  )
  const uniqueTerms = [...new Set(queryTerms)]
  const conceptGroups = uniqueTerms.map((term) => {
    const expanded = synonymMap[term] ?? [term]
    return [...new Set(expanded.map((value) => normalizeText(value)))]
  })
  const queryText = uniqueTerms.join(' ')
  const hintedCategories = [
    ...new Set(
      uniqueTerms.flatMap((term) => queryCategoryHints[term] ?? []),
    ),
  ]

  return {
    raw: cleanText(query),
    queryText,
    terms: uniqueTerms,
    conceptGroups,
    minPrice,
    maxPrice,
    minRating,
    minReviews,
    intents: [...intents],
    intentTokens: [...intentTokens],
    hintedCategories,
  }
}

function buildEffectiveFilters(parsedQuery, controls) {
  const priceMinInput = controls.minPrice === '' ? null : Number(controls.minPrice)
  const priceMaxInput = controls.maxPrice === '' ? null : Number(controls.maxPrice)
  const minRatingInput =
    controls.minRating === '0' ? null : Number.parseFloat(controls.minRating)
  const minReviewsInput =
    controls.minReviews === '0' ? null : Number.parseInt(controls.minReviews, 10)

  return {
    minPrice:
      parsedQuery.minPrice == null
        ? priceMinInput
        : priceMinInput == null
          ? parsedQuery.minPrice
          : Math.max(parsedQuery.minPrice, priceMinInput),
    maxPrice:
      parsedQuery.maxPrice == null
        ? priceMaxInput
        : priceMaxInput == null
          ? parsedQuery.maxPrice
          : Math.min(parsedQuery.maxPrice, priceMaxInput),
    minRating:
      parsedQuery.minRating == null
        ? minRatingInput
        : minRatingInput == null
          ? parsedQuery.minRating
          : Math.max(parsedQuery.minRating, minRatingInput),
    minReviews:
      parsedQuery.minReviews == null
        ? minReviewsInput
        : minReviewsInput == null
          ? parsedQuery.minReviews
          : Math.max(parsedQuery.minReviews, minReviewsInput),
    inStockOnly: controls.inStockOnly,
  }
}

function passesFilters(item, filters) {
  if (filters.minPrice != null && (item.price == null || item.price < filters.minPrice)) {
    return false
  }
  if (filters.maxPrice != null && (item.price == null || item.price > filters.maxPrice)) {
    return false
  }
  if (
    filters.minRating != null &&
    (item.rating == null || item.rating < filters.minRating)
  ) {
    return false
  }
  if (filters.minReviews != null && item.reviews < filters.minReviews) {
    return false
  }
  if (filters.inStockOnly && !item.inStock) {
    return false
  }
  return true
}

function getBrowseScore(item) {
  const ratingScore = (item.rating ?? 3.6) * 10
  const reviewScore = Math.log10(item.reviews + 10) * 16
  const stockScore = item.inStock ? 14 : -10
  return ratingScore + reviewScore + stockScore
}

function getIntentScore(item, intents) {
  let score = 0

  if (intents.includes('cheap')) {
    score += item.price == null ? -6 : ((MAX_PRICE_REFERENCE - item.price) / MAX_PRICE_REFERENCE) * 36
  }
  if (intents.includes('expensive')) {
    score += item.price == null ? -4 : (item.price / MAX_PRICE_REFERENCE) * 28
  }
  if (intents.includes('best') || intents.includes('highly rated')) {
    score += (item.rating ?? 0) * 18 + Math.log10(item.reviews + 10) * 18
  }
  if (intents.includes('popular')) {
    score += Math.log10(item.reviews + 10) * 22
  }

  return score
}

function getFieldSignals(item, conceptGroups) {
  if (conceptGroups.length === 0) {
    return {
      matchedConcepts: 0,
      titleMatches: 0,
      tagMatches: 0,
      brandMatches: 0,
      categoryMatches: 0,
      descriptionMatches: 0,
    }
  }

  let matchedConcepts = 0
  let titleMatches = 0
  let tagMatches = 0
  let brandMatches = 0
  let categoryMatches = 0
  let descriptionMatches = 0

  conceptGroups.forEach((group) => {
    const inTitle = group.some((term) => containsTerm(item.normalized.title, term))
    const inTags = group.some((term) =>
      item.normalized.tags.some((tag) => containsTerm(tag, term)),
    )
    const inCategory = group.some((term) =>
      containsTerm(item.normalized.category, term),
    )
    const inBrand = group.some((term) => containsTerm(item.normalized.brand, term))
    const inDescription = group.some((term) =>
      containsTerm(item.normalized.description, term),
    )

    if (inTitle || inTags || inCategory || inBrand || inDescription) {
      matchedConcepts += 1
    }
    if (inTitle) {
      titleMatches += 1
    }
    if (inTags) {
      tagMatches += 1
    }
    if (inBrand) {
      brandMatches += 1
    }
    if (inCategory) {
      categoryMatches += 1
    }
    if (inDescription) {
      descriptionMatches += 1
    }
  })

  return {
    matchedConcepts,
    titleMatches,
    tagMatches,
    brandMatches,
    categoryMatches,
    descriptionMatches,
  }
}

function evaluateItem(item, parsedQuery, filters) {
  const signals = getFieldSignals(item, parsedQuery.conceptGroups)
  const passesAppliedFilters = passesFilters(item, filters)
  const totalConcepts = parsedQuery.conceptGroups.length
  const matchedAll = totalConcepts === 0 || signals.matchedConcepts === totalConcepts
  const hasQueryText = parsedQuery.queryText.length > 0
  const exactTitle = hasQueryText && item.normalized.title === parsedQuery.queryText
  const titleStartsWith =
    hasQueryText && item.normalized.title.startsWith(parsedQuery.queryText)
  const titleContains =
    hasQueryText && item.normalized.title.includes(parsedQuery.queryText)
  const hintedCategoryMatch = parsedQuery.hintedCategories.includes(item.category)

  let score = getBrowseScore(item)

  if (exactTitle) {
    score += 220
  }
  if (titleStartsWith) {
    score += 92
  }
  if (titleContains) {
    score += 44
  }
  if (signals.titleMatches === totalConcepts && totalConcepts > 0) {
    score += 120
  }

  score += signals.titleMatches * 44
  score += signals.tagMatches * 30
  score += signals.categoryMatches * 26
  score += signals.brandMatches * 22
  score += signals.descriptionMatches * 8

  if (hintedCategoryMatch) {
    score += 40
  }

  score += getIntentScore(item, parsedQuery.intents)

  const relatedScore =
    signals.titleMatches * 44 +
    signals.tagMatches * 26 +
    signals.categoryMatches * 24 +
    signals.brandMatches * 18 +
    signals.descriptionMatches * 8 +
    (hintedCategoryMatch ? 84 : 0) +
    getIntentScore(item, parsedQuery.intents) +
    getBrowseScore(item)

  return {
    item,
    score,
    relatedScore,
    matchedAll,
    matchedConcepts: signals.matchedConcepts,
    passesAppliedFilters,
  }
}

function sortEntries(entries, sortBy) {
  return [...entries].sort((left, right) => {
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
      return left.item.price - right.item.price || right.score - left.score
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
      return right.item.price - left.item.price || right.score - left.score
    }

    if (sortBy === 'highest-rated') {
      return (
        (right.item.rating ?? 0) - (left.item.rating ?? 0) ||
        right.item.reviews - left.item.reviews ||
        right.score - left.score
      )
    }

    if (sortBy === 'most-reviewed') {
      return (
        right.item.reviews - left.item.reviews ||
        (right.item.rating ?? 0) - (left.item.rating ?? 0) ||
        right.score - left.score
      )
    }

    return right.score - left.score
  })
}

function getCategoryCounts(items) {
  return items.reduce((counts, item) => {
    counts[item.category] = (counts[item.category] ?? 0) + 1
    return counts
  }, {})
}

function summarizeFilters(filters) {
  const parts = []

  if (filters.minPrice != null && filters.maxPrice != null) {
    parts.push(`${formatPrice(filters.minPrice)} to ${formatPrice(filters.maxPrice)}`)
  } else if (filters.maxPrice != null) {
    parts.push(`under ${formatPrice(filters.maxPrice)}`)
  } else if (filters.minPrice != null) {
    parts.push(`over ${formatPrice(filters.minPrice)}`)
  }

  if (filters.minRating != null) {
    parts.push(`${filters.minRating}+ stars`)
  }

  if (filters.minReviews != null) {
    parts.push(`${filters.minReviews.toLocaleString()}+ reviews`)
  }

  if (filters.inStockOnly) {
    parts.push('in stock only')
  }

  return parts
}

function getResultCategories(entries, selectedCategory) {
  const counts = entries.reduce((map, entry) => {
    if (selectedCategory !== 'All' && entry.item.category === selectedCategory) {
      return map
    }

    map[entry.item.category] = (map[entry.item.category] ?? 0) + 1
    return map
  }, {})

  return Object.entries(counts)
    .sort((left, right) => right[1] - left[1])
    .slice(0, 3)
    .map(([category]) => category)
}

function buildFallback(entries, parsedQuery, selectedCategory, filters) {
  const exactMatches = entries.filter(
    (entry) => entry.passesAppliedFilters && entry.matchedAll,
  )
  const exactCategoryMatches =
    selectedCategory === 'All'
      ? exactMatches
      : exactMatches.filter((entry) => entry.item.category === selectedCategory)

  if (exactCategoryMatches.length > 0) {
    return {
      mode: 'exact',
      entries: sortEntries(exactCategoryMatches, filters.sortBy),
      categories: [],
      relaxedOutsideFilters: false,
    }
  }

  if (selectedCategory !== 'All' && exactMatches.length > 0) {
    return {
      mode: 'category-mismatch',
      entries: sortEntries(exactMatches, filters.sortBy),
      categories: getResultCategories(exactMatches, selectedCategory),
      relaxedOutsideFilters: false,
    }
  }

  const relatedWithFilters = sortEntries(
    entries.filter(
      (entry) =>
        entry.passesAppliedFilters &&
        (entry.relatedScore > 0 || parsedQuery.conceptGroups.length === 0),
    ),
    'recommended',
  )

  const hintedRelatedWithFilters =
    parsedQuery.hintedCategories.length > 0
      ? relatedWithFilters.filter((entry) =>
          parsedQuery.hintedCategories.includes(entry.item.category),
        )
      : []

  if (hintedRelatedWithFilters.length > 0) {
    return {
      mode: 'related',
      entries: hintedRelatedWithFilters,
      categories: getResultCategories(hintedRelatedWithFilters, selectedCategory),
      relaxedOutsideFilters: false,
    }
  }

  if (relatedWithFilters.length > 0) {
    return {
      mode: 'related',
      entries: relatedWithFilters,
      categories: getResultCategories(relatedWithFilters, selectedCategory),
      relaxedOutsideFilters: false,
    }
  }

  const relatedWithoutFilters = sortEntries(
    entries.filter((entry) => entry.relatedScore > 0),
    'recommended',
  )

  return {
    mode: 'related',
    entries: relatedWithoutFilters,
    categories: getResultCategories(relatedWithoutFilters, selectedCategory),
    relaxedOutsideFilters: relatedWithoutFilters.length > 0,
  }
}

function getSuggestions({ items, query, recentSearches }) {
  const normalizedQuery = normalizeText(query)
  const suggestions = new Map()

  function addSuggestion(value, label, score) {
    const cleaned = cleanText(value)
    const key = normalizeText(cleaned)

    if (!cleaned || !key) {
      return
    }

    const existing = suggestions.get(key)

    if (!existing || score > existing.score) {
      suggestions.set(key, { value: cleaned, label, score })
    }
  }

  if (!normalizedQuery) {
    recentSearches.forEach((recent, index) => {
      addSuggestion(recent, 'recent', 200 - index)
    })
    starterSuggestions.forEach((suggestion, index) => {
      addSuggestion(suggestion.value, suggestion.label, 150 - index)
    })

    return [...suggestions.values()]
      .sort((left, right) => right.score - left.score)
      .slice(0, 8)
  }

  recentSearches.forEach((recent, index) => {
    const normalizedRecent = normalizeText(recent)

    if (
      normalizedRecent.startsWith(normalizedQuery) ||
      normalizedRecent.includes(normalizedQuery)
    ) {
      addSuggestion(recent, 'recent', 210 - index)
    }
  })

  starterSuggestions.forEach((suggestion, index) => {
    const normalizedValue = normalizeText(suggestion.value)

    if (
      normalizedValue.startsWith(normalizedQuery) ||
      normalizedValue.includes(normalizedQuery)
    ) {
      addSuggestion(suggestion.value, suggestion.label, 180 - index)
    }
  })

  items.forEach((item) => {
    const title = item.title
    const brand = item.brand
    const category = item.category

    if (containsTerm(title, normalizedQuery) || item.normalized.title.startsWith(normalizedQuery)) {
      addSuggestion(title, 'title', 160 + getBrowseScore(item))
    }

    if (
      containsTerm(brand, normalizedQuery) ||
      item.normalized.brand.startsWith(normalizedQuery)
    ) {
      addSuggestion(brand, 'brand', 135)
    }

    if (
      containsTerm(category, normalizedQuery) ||
      item.normalized.category.startsWith(normalizedQuery)
    ) {
      addSuggestion(category, 'category', 132)
    }

    item.tags.forEach((tag) => {
      if (containsTerm(tag, normalizedQuery) || normalizeText(tag).startsWith(normalizedQuery)) {
        addSuggestion(tag, materialTags.has(normalizeText(tag)) ? 'material' : 'recommended', 126)
      }
    })
  })

  return [...suggestions.values()]
    .sort((left, right) => right.score - left.score)
    .slice(0, 8)
}

function ProductCard({ item }) {
  const [imageMissing, setImageMissing] = useState(!item.image)

  return (
    <article className="product-card">
      <div className="card-media">
        {!imageMissing ? (
          <img
            src={item.image}
            alt={item.title}
            loading="lazy"
            onError={() => setImageMissing(true)}
          />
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
  )
}

function App() {
  const [items, setItems] = useState([])
  const [query, setQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [sortBy, setSortBy] = useState('recommended')
  const [visibleCount, setVisibleCount] = useState(RESULTS_STEP)
  const [status, setStatus] = useState({ loading: true, error: '' })
  const [recentSearches, setRecentSearches] = useState([])
  const [isSearchFocused, setIsSearchFocused] = useState(false)
  const [highlightedSuggestion, setHighlightedSuggestion] = useState(0)
  const [minPrice, setMinPrice] = useState('')
  const [maxPrice, setMaxPrice] = useState('')
  const [minRating, setMinRating] = useState('0')
  const [minReviews, setMinReviews] = useState('0')
  const [inStockOnly, setInStockOnly] = useState(false)
  const [isCategoryOpen, setIsCategoryOpen] = useState(false)
  const [isFiltersOpen, setIsFiltersOpen] = useState(false)
  const deferredQuery = useDeferredValue(query)
  const blurTimeoutRef = useRef(null)
  const consoleRef = useRef(null)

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

    try {
      const stored = window.localStorage.getItem(RECENT_SEARCH_KEY)

      if (stored) {
        setRecentSearches(JSON.parse(stored))
      }
    } catch {
      setRecentSearches([])
    }

    loadItems()

    return () => {
      cancelled = true

      if (blurTimeoutRef.current) {
        window.clearTimeout(blurTimeoutRef.current)
      }
    }
  }, [])

  useEffect(() => {
    setVisibleCount(RESULTS_STEP)
  }, [
    deferredQuery,
    selectedCategory,
    sortBy,
    minPrice,
    maxPrice,
    minRating,
    minReviews,
    inStockOnly,
  ])

  const parsedQuery = parseSearchQuery(deferredQuery)
  const effectiveFilters = buildEffectiveFilters(parsedQuery, {
    minPrice,
    maxPrice,
    minRating,
    minReviews,
    inStockOnly,
  })
  const categoryCounts = getCategoryCounts(items)
  const categories = ['All', ...Object.keys(categoryCounts).sort()]
  const evaluatedEntries = items.map((item) =>
    evaluateItem(item, parsedQuery, effectiveFilters),
  )
  const fallback = buildFallback(evaluatedEntries, parsedQuery, selectedCategory, {
    sortBy,
  })
  const resultEntries =
    fallback.mode === 'exact'
      ? selectedCategory === 'All'
        ? fallback.entries
        : fallback.entries.filter((entry) => entry.item.category === selectedCategory)
      : fallback.entries
  const visibleResults = resultEntries.slice(0, visibleCount)
  const hasMoreResults = visibleCount < resultEntries.length
  const categoriesWithCounts = categories.map((category) => ({
    label: category,
    count: category === 'All' ? items.length : categoryCounts[category] ?? 0,
  }))
  const filterSummaryParts = summarizeFilters(effectiveFilters)
  const suggestions = getSuggestions({
    items,
    query,
    recentSearches,
  })

  useEffect(() => {
    setHighlightedSuggestion(0)
  }, [query, selectedCategory, isSearchFocused])

  useEffect(() => {
    function handlePointerDown(event) {
      if (consoleRef.current && !consoleRef.current.contains(event.target)) {
        setIsCategoryOpen(false)
        setIsFiltersOpen(false)
      }
    }

    document.addEventListener('mousedown', handlePointerDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
    }
  }, [])

  function storeRecentSearch(nextQuery) {
    const cleaned = cleanText(nextQuery)

    if (!cleaned) {
      return
    }

    const nextSearches = [
      cleaned,
      ...recentSearches.filter(
        (item) => normalizeText(item) !== normalizeText(cleaned),
      ),
    ].slice(0, RECENT_SEARCH_LIMIT)

    setRecentSearches(nextSearches)
    window.localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(nextSearches))
  }

  function applySuggestion(value) {
    setQuery(value)
    setIsSearchFocused(false)
    setIsCategoryOpen(false)
    setIsFiltersOpen(false)
    storeRecentSearch(value)
  }

  function clearAllFilters() {
    setSelectedCategory('All')
    setSortBy('recommended')
    setMinPrice('')
    setMaxPrice('')
    setMinRating('0')
    setMinReviews('0')
    setInStockOnly(false)
  }

  function clearSearchAndFilters() {
    const currentScrollY = window.scrollY
    setQuery('')
    setIsSearchFocused(false)
    setIsCategoryOpen(false)
    setIsFiltersOpen(false)
    clearAllFilters()
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: currentScrollY, left: 0, behavior: 'auto' })
    })
  }

  const queryLabel = cleanText(query)
  const exactCategories = fallback.categories
  const categoryButtonLabel =
    selectedCategory === 'All' ? 'All categories' : selectedCategory
  const detailFilterCount = [
    effectiveFilters.minPrice != null || effectiveFilters.maxPrice != null,
    effectiveFilters.minRating != null,
    effectiveFilters.minReviews != null,
    effectiveFilters.inStockOnly,
  ].filter(Boolean).length
  const hasActiveControls =
    queryLabel ||
    selectedCategory !== 'All' ||
    sortBy !== 'recommended' ||
    minPrice ||
    maxPrice ||
    minRating !== '0' ||
    minReviews !== '0' ||
    inStockOnly

  let summaryTitle = `Showing ${visibleResults.length} matches`
  let summaryNote = 'Results update live as you type.'

  if (fallback.mode === 'exact') {
    if (queryLabel) {
      summaryTitle = `Showing ${resultEntries.length} matches for "${queryLabel}"`
    } else if (selectedCategory !== 'All') {
      summaryTitle = `Showing ${resultEntries.length} ${selectedCategory} results`
    } else {
      summaryTitle = `Showing ${resultEntries.length} ranked catalog picks`
    }

    if (filterSummaryParts.length > 0) {
      summaryNote = `Filtered to ${filterSummaryParts.join(', ')}.`
    } else if (parsedQuery.intents.length > 0) {
      summaryNote = `Ranking favors ${parsedQuery.intents
        .map((intent) => intentLabels[intent] ?? intent)
        .join(', ')}.`
    } else {
      summaryNote = 'Best match favors title relevance first, then ratings, reviews, and stock.'
    }
  }

  if (fallback.mode === 'category-mismatch') {
    const betterCategories = exactCategories.join(' and ')
    summaryTitle =
      queryLabel && selectedCategory !== 'All'
        ? `No exact ${selectedCategory} matches for "${queryLabel}".`
        : `No exact matches in ${selectedCategory}.`
    summaryNote = `Showing ${visibleResults.length} related results from ${betterCategories}.`
  }

  if (fallback.mode === 'related') {
    if (queryLabel) {
      summaryTitle = `No exact matches for "${queryLabel}".`
    } else {
      summaryTitle = 'No exact matches for the current filter set.'
    }

    if (fallback.relaxedOutsideFilters) {
      summaryNote =
        'Showing the closest related products and popular picks outside the strict filter set. Clear a filter to broaden the search.'
    } else {
      summaryNote =
        'Showing the closest related products so the search never dead-ends.'
    }
  }

  return (
    <main className="page-shell">
      <div className="sticky-shell" ref={consoleRef}>
        <header className="topbar">
          <div className="wordmark-wrap">
            <h1 className="wordmark">Downshift</h1>
            <p className="wordmark-subtitle">Product Discovery</p>
          </div>
        </header>

        <section className="search-console" aria-label="Catalog controls">
          <form
            className="search-block"
            onSubmit={(event) => {
              event.preventDefault()
              storeRecentSearch(query)
              setIsSearchFocused(false)
              setIsCategoryOpen(false)
              setIsFiltersOpen(false)
            }}
          >
            <label className="field-label" htmlFor="catalog-search">
              Search
            </label>
            <div className="search-input-wrap">
              <input
                id="catalog-search"
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value)
                  setIsSearchFocused(true)
                }}
                onFocus={() => {
                  if (blurTimeoutRef.current) {
                    window.clearTimeout(blurTimeoutRef.current)
                  }
                  setIsSearchFocused(true)
                }}
                onBlur={() => {
                  blurTimeoutRef.current = window.setTimeout(() => {
                    setIsSearchFocused(false)
                  }, 100)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowDown' && suggestions.length > 0) {
                    event.preventDefault()
                    setHighlightedSuggestion((index) =>
                      index >= suggestions.length - 1 ? 0 : index + 1,
                    )
                  }

                  if (event.key === 'ArrowUp' && suggestions.length > 0) {
                    event.preventDefault()
                    setHighlightedSuggestion((index) =>
                      index <= 0 ? suggestions.length - 1 : index - 1,
                    )
                  }

                  if (event.key === 'Enter' && isSearchFocused && suggestions.length > 0) {
                    const selectedSuggestion = suggestions[highlightedSuggestion]

                    if (selectedSuggestion) {
                      event.preventDefault()
                      applySuggestion(selectedSuggestion.value)
                    }
                  }

                  if (event.key === 'Escape') {
                    event.preventDefault()
                    if (blurTimeoutRef.current) {
                      window.clearTimeout(blurTimeoutRef.current)
                    }
                    setIsSearchFocused(false)
                    setIsCategoryOpen(false)
                    setIsFiltersOpen(false)
                    event.currentTarget.blur()
                  }
                }}
                placeholder="Try oak lamp, lamp under 300, or 4 stars 1000 reviews"
                autoComplete="off"
              />
            </div>

            {isSearchFocused && suggestions.length > 0 ? (
              <div className="suggestions-popover" role="listbox">
                {suggestions.map((suggestion, index) => (
                  <button
                    key={`${suggestion.label}-${suggestion.value}`}
                    type="button"
                    className={
                      index === highlightedSuggestion
                        ? 'suggestion-row is-highlighted'
                        : 'suggestion-row'
                    }
                    onMouseDown={(event) => {
                      event.preventDefault()
                      applySuggestion(suggestion.value)
                    }}
                    onMouseEnter={() => setHighlightedSuggestion(index)}
                  >
                    <span>{suggestion.value}</span>
                    <span className="suggestion-label">{suggestion.label}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </form>

          <div className="console-controls">
            <div className="sort-block compact-field">
              <label className="field-label" htmlFor="price-sort">
                Sort
              </label>
              <select
                id="price-sort"
                value={sortBy}
                onChange={(event) => {
                  setSortBy(event.target.value)
                }}
              >
                <option value="recommended">Best match</option>
                <option value="price-asc">Price: Low to high</option>
                <option value="price-desc">Price: High to low</option>
                <option value="highest-rated">Highest rated</option>
                <option value="most-reviewed">Most reviewed</option>
              </select>
            </div>

            <div className="menu-block">
              <span className="field-label">Category</span>
              <button
                type="button"
                className={isCategoryOpen ? 'toolbar-button is-open' : 'toolbar-button'}
                onClick={() => {
                  setIsCategoryOpen((open) => !open)
                  setIsFiltersOpen(false)
                  setIsSearchFocused(false)
                }}
              >
                <span>{categoryButtonLabel}</span>
                <span className="toolbar-count">{selectedCategory === 'All' ? 'All' : '1'}</span>
              </button>

              {isCategoryOpen ? (
                <div className="menu-popover category-popover">
                  <div className="popover-chip-grid" aria-label="Filter by category">
                    {categoriesWithCounts.map((category) => (
                      <button
                        key={category.label}
                        type="button"
                        className={
                          selectedCategory === category.label ? 'chip is-active' : 'chip'
                        }
                        onClick={() => {
                          setSelectedCategory(category.label)
                          setIsCategoryOpen(false)
                        }}
                      >
                        <span>{category.label}</span>
                        <span className="chip-count">{category.count}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="menu-block">
              <span className="field-label">Filters</span>
              <button
                type="button"
                className={isFiltersOpen ? 'toolbar-button is-open' : 'toolbar-button'}
                onClick={() => {
                  setIsFiltersOpen((open) => !open)
                  setIsCategoryOpen(false)
                  setIsSearchFocused(false)
                }}
              >
                <span>Filters</span>
                <span className="toolbar-count">{detailFilterCount}</span>
              </button>

              {isFiltersOpen ? (
                <div className="menu-popover filters-popover">
                  <div className="filter-grid">
                    <div className="filter-group">
                      <label className="field-label" htmlFor="min-price">
                        Price
                      </label>
                      <div className="range-row">
                        <input
                          id="min-price"
                          type="number"
                          inputMode="numeric"
                          placeholder="Min"
                          value={minPrice}
                          onChange={(event) => {
                            setMinPrice(event.target.value)
                          }}
                        />
                        <input
                          type="number"
                          inputMode="numeric"
                          placeholder="Max"
                          value={maxPrice}
                          onChange={(event) => {
                            setMaxPrice(event.target.value)
                          }}
                        />
                      </div>
                    </div>

                    <div className="filter-group compact-field">
                      <label className="field-label" htmlFor="min-rating">
                        Min rating
                      </label>
                      <select
                        id="min-rating"
                        value={minRating}
                        onChange={(event) => {
                          setMinRating(event.target.value)
                        }}
                      >
                        <option value="0">Any</option>
                        <option value="4">4+ stars</option>
                        <option value="4.5">4.5+ stars</option>
                        <option value="4.8">4.8+ stars</option>
                      </select>
                    </div>

                    <div className="filter-group compact-field">
                      <label className="field-label" htmlFor="min-reviews">
                        Min reviews
                      </label>
                      <select
                        id="min-reviews"
                        value={minReviews}
                        onChange={(event) => {
                          setMinReviews(event.target.value)
                        }}
                      >
                        <option value="0">Any</option>
                        <option value="100">100+</option>
                        <option value="500">500+</option>
                        <option value="1000">1000+</option>
                      </select>
                    </div>

                    <label className="stock-toggle filter-stock-toggle">
                      <input
                        type="checkbox"
                        checked={inStockOnly}
                        onChange={(event) => {
                          setInStockOnly(event.target.checked)
                        }}
                      />
                      <span>In stock only</span>
                    </label>
                  </div>
                </div>
              ) : null}
            </div>

            <button
              type="button"
              className="secondary-button console-clear"
              onMouseDown={(event) => {
                event.preventDefault()
              }}
              onClick={clearSearchAndFilters}
            >
              Clear
            </button>
          </div>

          <div
            className={hasActiveControls ? 'active-bar' : 'active-bar is-empty'}
            aria-label="Active search context"
          >
            {hasActiveControls ? (
              <div className="active-pills">
                {queryLabel ? <span className="active-pill">Query: {queryLabel}</span> : null}
                {selectedCategory !== 'All' ? (
                  <span className="active-pill">Category: {selectedCategory}</span>
                ) : null}
                {filterSummaryParts.map((part) => (
                  <span className="active-pill" key={part}>
                    {part}
                  </span>
                ))}
                {parsedQuery.intents.map((intent) => (
                  <span className="active-pill" key={intent}>
                    {intentLabels[intent] ?? intent}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        </section>
      </div>

      <section className="results-panel" aria-live="polite">
        <div className="results-head">
          <div>
            <h2>Results</h2>
            <p>{summaryTitle}</p>
          </div>
          <p className="active-query">{summaryNote}</p>
        </div>

        {fallback.mode !== 'exact' && !status.loading && !status.error ? (
          <div className="fallback-banner">
            <div>
              <h3>Related directions</h3>
              <p>
                {fallback.mode === 'category-mismatch'
                  ? `No exact ${selectedCategory} matches. Better matches appear in ${exactCategories.join(
                      ' and ',
                    )}.`
                  : 'No exact matches survived the current search rules, so these are the closest related products.'}
              </p>
            </div>
            <div className="fallback-actions">
              {exactCategories.map((category) => (
                <button
                  key={category}
                  type="button"
                  className="secondary-button"
                  onClick={() => {
                    setSelectedCategory(category)
                  }}
                >
                  View {category} results
                </button>
              ))}
              {selectedCategory !== 'All' ? (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => {
                    setSelectedCategory('All')
                  }}
                >
                  Clear {selectedCategory} filter
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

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

        {!status.loading && !status.error && visibleResults.length === 0 ? (
          <div className="empty-state">
            <h3>No exact results yet</h3>
            <p>
              Try a broader product type, clear a filter, or use one of the
              starter suggestions above.
            </p>
          </div>
        ) : null}

        {!status.loading && !status.error && visibleResults.length > 0 ? (
          <>
            <div className="card-grid">
              {visibleResults.map((entry) => (
                <ProductCard item={entry.item} key={entry.item.id} />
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

            <footer className="results-footer">
              <p>
                Built as a focused product discovery page. Search understands product terms,
                price, ratings, reviews, and category.
              </p>
            </footer>
          </>
        ) : null}
      </section>
    </main>
  )
}

export default App

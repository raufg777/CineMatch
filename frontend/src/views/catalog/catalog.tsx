"use client"

import {
  Box, Button, Card, Chip, Dialog, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography,
  useMediaQuery, useTheme,
} from "@mui/material"
import { useEffect, useState } from "react"
import { FeaturedFilm, MovieGrid, SearchPanel } from "@/widgets/movie-list/movie-components"
import { backendRequest, type MoviePage } from "@/shared/api/backend"
import { PageError, PageLoading } from "@/shared/ui/page-status"

const emptyFilters = { genre: "", from: "", to: "", minimum: "", country: "" }
const sortOptions = { rating: "По рейтингу", popularity: "По популярности", year: "По году выпуска" }
type Filters = typeof emptyFilters
type Sort = keyof typeof sortOptions

function searchParams(query: string, sort: Sort, filters: Filters) {
  const params = new URLSearchParams({ q: query.trim(), sort })
  if (filters.genre) params.set("genre", filters.genre)
  if (filters.country) params.set("country", filters.country)
  if (!badRange(filters)) {
    if (filters.from) params.set("yearFrom", filters.from)
    if (filters.to) params.set("yearTo", filters.to)
  }
  if (filters.minimum && Number(filters.minimum) >= 0 && Number(filters.minimum) <= 10) {
    params.set("minRating", filters.minimum)
  }
  return params.toString()
}

function countLabel(value: number) {
  const plurals = new Intl.PluralRules("ru")
  const word = { one: "фильм", few: "фильма", many: "фильмов", other: "фильма", zero: "фильмов", two: "фильма" }
  return value + " " + word[plurals.select(value)]
}

function FilterFields({ value, onChange, invalid, genres, countries }: {
  value: Filters
  onChange: (field: keyof Filters, next: string) => void
  invalid: boolean
  genres: string[]
  countries: MoviePage["countries"]
}) {
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(5, minmax(0, 1fr))" }, gap: 2 }}>
      <TextField select size="small" label="Жанр" value={value.genre}
        slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
        onChange={event => onChange("genre", event.target.value)}>
        <MenuItem value="">Все жанры</MenuItem>
        {genres.map(genre => <MenuItem key={genre} value={genre}>{genre}</MenuItem>)}
      </TextField>
      <TextField size="small" label="Год от" type="number" placeholder="Любой" value={value.from} slotProps={{ inputLabel: { shrink: true } }}
        onChange={event => onChange("from", event.target.value)} />
      <TextField size="small" label="Год до" type="number" placeholder="Любой" value={value.to} error={invalid}
        helperText={invalid ? "Проверьте диапазон годов" : undefined} slotProps={{ inputLabel: { shrink: true } }}
        onChange={event => onChange("to", event.target.value)} />
      <TextField size="small" label="Мин. рейтинг" type="number" placeholder="Любой" value={value.minimum}
        error={badMinimum(value.minimum)} helperText={badMinimum(value.minimum) ? "Введите число от 0 до 10" : undefined}
        slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: 0, max: 10, step: 0.1 } }}
        onChange={event => onChange("minimum", event.target.value)} />
      <TextField select size="small" label="Страна" value={value.country}
        slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
        onChange={event => onChange("country", event.target.value)}>
        <MenuItem value="">Все страны</MenuItem>
        {countries.map(country => <MenuItem key={country.code} value={country.code}>{country.name}</MenuItem>)}
      </TextField>
    </Box>
  )
}

function badRange(filters: Filters) {
  const invalidYear = (value: string) => value !== "" && (!Number.isInteger(Number(value)) || Number(value) < 1 || Number(value) > 9999)
  return invalidYear(filters.from) || invalidYear(filters.to)
    || Boolean(filters.from && filters.to && Number(filters.from) > Number(filters.to))
}

function badMinimum(value: string) {
  return value !== "" && !(Number(value) >= 0 && Number(value) <= 10)
}

export function Catalog({ query, showFilters, initial, genres }: {
  query: string; showFilters: boolean; initial: MoviePage; genres: string[]
}) {
  const theme = useTheme()
  const desktop = useMediaQuery(theme.breakpoints.up("md"))
  const [search, setSearch] = useState(query)
  const [desktopFilters, setDesktopFilters] = useState(true)
  const [mobileFilters, setMobileFilters] = useState(showFilters)
  const [filters, setFilters] = useState(emptyFilters)
  const [draft, setDraft] = useState(emptyFilters)
  const [sort, setSort] = useState<Sort>("rating")
  const [showAll, setShowAll] = useState(false)
  const [mobileRangeError, setMobileRangeError] = useState(false)
  const [retry, setRetry] = useState(0)
  const key = searchParams(search, sort, filters)
  const initialKey = searchParams(query, "rating", emptyFilters)
  const [result, setResult] = useState({ key: initialKey, retry: 0, data: initial as MoviePage | null })
  const [more, setMore] = useState<{ key: string; retry: number; data?: MoviePage; pending: boolean; error?: boolean }>()
  useEffect(() => {
    if (key === initialKey && retry === 0) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      backendRequest<MoviePage>(`/movies?${key}`, { signal: controller.signal })
        .then(data => { if (!controller.signal.aborted) setResult({ key, retry, data }) })
        .catch(() => { if (!controller.signal.aborted) setResult({ key, retry, data: null }) })
    }, 150)
    return () => { clearTimeout(timer); controller.abort() }
  }, [key, initialKey, retry])

  const settled = key === result.key && retry === result.retry
  const currentMore = more?.key === key && more.retry === retry ? more : undefined
  const data = currentMore?.data ?? (key === initialKey && retry === 0 && !settled ? initial : settled ? result.data : undefined)
  const countries = initial.countries
  const featured = data?.featured
  const matches = data?.items ?? []
  const normalizedSearch = search.trim()
  const filtered = Object.values(filters).some(Boolean)
  const invalidRange = badRange(filters)
  const previewOnly = !desktop && !normalizedSearch && !filtered && sort === "rating" && !showAll
  const visible = previewOnly ? matches.slice(0, 7) : matches

  async function loadMore() {
    const active = { key, retry, data: currentMore?.data, pending: true }
    setMore(active)
    try {
      const page = await backendRequest<MoviePage>(`/movies?${key}&offset=${matches.length}`)
      const items = [...new Map([...matches, ...page.items].map(movie => [movie.id, movie])).values()]
      setMore(previous => previous === active ? { ...active, pending: false, data: { ...page, items } } : previous)
    } catch {
      setMore(previous => previous === active ? { ...active, pending: false, error: true } : previous)
    }
  }

  const sortControl = (
    <TextField select label="Сортировка" size="small" value={sort} sx={{ width: { xs: 220, md: 220 } }}
      onChange={event => setSort(event.target.value as Sort)}>
      {Object.entries(sortOptions).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
    </TextField>
  )

  return (
    <Stack spacing={3} data-screen="catalog" sx={{ pb: { md: 1 } }}>
      <Typography variant="h1">Каталог фильмов</Typography>
      {featured && !normalizedSearch && !filtered && <FeaturedFilm movie={featured} />}
      <Stack spacing={1.5}>
        <SearchPanel catalog query={query} onSearch={setSearch} filtersOpen={desktop ? desktopFilters : mobileFilters}
          onFilters={() => {
            if (desktop) { setDesktopFilters(!desktopFilters); return }
            setDraft(filters)
            setMobileRangeError(false)
            setMobileFilters(true)
          }} />
        <Box sx={{ display: { md: "none" }, height: 44 }}>{!desktop && sortControl}</Box>
      </Stack>
      {desktopFilters && (
        <Card component="section" elevation={0} sx={{ display: { xs: "none", md: "block" }, p: 2, minHeight: 124 }}>
          <Stack spacing={2}>
            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Typography fontWeight={700}>Фильтры</Typography>
              <Button color="secondary" onClick={() => setFilters(emptyFilters)}>Сбросить</Button>
            </Stack>
            {desktop && <FilterFields value={filters} invalid={invalidRange} genres={genres} countries={countries}
              onChange={(field, value) => setFilters(previous => ({ ...previous, [field]: value }))} />}
          </Stack>
        </Card>
      )}
      <Dialog open={!desktop && mobileFilters} onClose={() => setMobileFilters(false)}
        fullWidth maxWidth="sm" aria-labelledby="filters-title" slotProps={{ paper: { sx: { m: 2, width: "calc(100% - 32px)" } } }}>
        <DialogTitle id="filters-title">Фильтры</DialogTitle>
        <DialogContent>
          <Stack component="form" spacing={2} sx={{ pt: 1 }} onSubmit={event => {
            event.preventDefault()
            setMobileRangeError(badRange(draft))
            if (badRange(draft) || badMinimum(draft.minimum)) return
            setFilters(draft)
            setMobileFilters(false)
          }}>
            <FilterFields value={draft} invalid={mobileRangeError} genres={genres} countries={countries}
              onChange={(field, value) => { setDraft(previous => ({ ...previous, [field]: value })); setMobileRangeError(false) }} />
            <Stack direction="row" justifyContent="space-between">
              <Button color="secondary" onClick={() => { setDraft(emptyFilters); setMobileRangeError(false) }}>Сбросить</Button>
              <Button type="submit" variant="contained">Применить</Button>
            </Stack>
          </Stack>
        </DialogContent>
      </Dialog>
      <Stack spacing={{ xs: 1.5, md: 3 }}>
        <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1} sx={{ minHeight: { xs: 20, md: 40 } }}>
          <Typography role="status" variant="body2" color="text.secondary" sx={{ flex: 1, fontSize: { md: 16 } }}>
            {data && countLabel(previewOnly ? visible.length : data.total)}
          </Typography>
          {filters.country && <Chip label={"Страна: " + countries.find(country => country.code === filters.country)?.name}
            onDelete={() => setFilters({ ...filters, country: "" })} />}
          <Box sx={{ display: { xs: "none", md: "block" } }}>{desktop && sortControl}</Box>
        </Stack>
        {data === undefined ? <PageLoading /> : data === null ? <PageError onRetry={() => setRetry(value => value + 1)} />
          : visible.length ? <MovieGrid movies={visible} showFeatured /> : <Typography>Фильмы не найдены.</Typography>}
        {previewOnly && visible.length < matches.length &&
          <Button onClick={() => setShowAll(true)} color="secondary" sx={{ alignSelf: "start" }}>Показать ещё</Button>}
        {!previewOnly && data && matches.length < data.total && (
          currentMore?.error ? <PageError onRetry={loadMore} /> :
            <Button loading={currentMore?.pending} onClick={loadMore} color="secondary" sx={{ alignSelf: "start" }}>Показать ещё</Button>
        )}
      </Stack>
    </Stack>
  )
}

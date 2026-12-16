"use client"

import {
  Box, Button, Card, Chip, Dialog, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography,
  useMediaQuery, useTheme,
} from "@mui/material"
import NextLink from "next/link"
import { useState } from "react"
import { FeaturedFilm, MovieGrid, Poster, SearchPanel } from "@/widgets/movie-list/movie-components"
import catalogDemo from "../../../mocks/demo/catalog.json"
import { genres } from "@/entities/genre/model"
import { featuredId, movies, type Movie } from "@/entities/movie/model"

const countries = Array.from(new Set(movies.flatMap(movie => movie.country ? [movie.country] : [])))
  .sort(new Intl.Collator("ru").compare)
const emptyFilters = { genre: "", from: "", to: "", minimum: "", country: "" }
const sortOptions = { rating: "По рейтингу", popularity: "По популярности", year: "По году выпуска" }
const mobileFilms = new Set(catalogDemo.mobilePreviewFilmIds)
type Filters = typeof emptyFilters
type Sort = keyof typeof sortOptions

function sortValue(movie: Movie, sort: Sort) {
  if (sort === "year") return movie.year
  return (sort === "rating" ? movie.externalRating : movie.popularity) ?? -1
}

function countLabel(value: number) {
  const plurals = new Intl.PluralRules("ru")
  const word = { one: "фильм", few: "фильма", many: "фильмов", other: "фильма", zero: "фильмов", two: "фильма" }
  return value + " " + word[plurals.select(value)]
}

function FilterFields({ value, onChange, invalid }: {
  value: Filters
  onChange: (field: keyof Filters, next: string) => void
  invalid: boolean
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
        slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: 0, max: 10, step: 0.1 } }}
        onChange={event => onChange("minimum", event.target.value)} />
      <TextField select size="small" label="Страна" value={value.country}
        slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
        onChange={event => onChange("country", event.target.value)}>
        <MenuItem value="">Все страны</MenuItem>
        {countries.map(country => <MenuItem key={country} value={country}>{country}</MenuItem>)}
      </TextField>
    </Box>
  )
}

function badRange(filters: Filters) {
  return Boolean(filters.from && filters.to && Number(filters.from) > Number(filters.to))
}

export function Catalog({ query, showFilters }: { query: string; showFilters: boolean }) {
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
  const normalizeSearch = (value: string) => value.trim().toLocaleLowerCase("ru").replace(/ё/g, "е")
  const normalizedSearch = normalizeSearch(search)
  const filtered = Object.values(filters).some(Boolean)
  const invalidRange = badRange(filters)
  const featured = movies.find(movie => movie.id === featuredId)
  const matches = movies.filter(movie => (
    normalizeSearch(movie.title).includes(normalizedSearch) &&
    (!filters.genre || movie.genres.includes(filters.genre)) &&
    (!filters.from || invalidRange || movie.year >= Number(filters.from)) &&
    (!filters.to || invalidRange || movie.year <= Number(filters.to)) &&
    (!filters.minimum || (movie.externalRating ?? -1) >= Number(filters.minimum)) &&
    (!filters.country || movie.country === filters.country)
  )).sort((a, b) => sortValue(b, sort) - sortValue(a, sort))
  const previewOnly = !desktop && !normalizedSearch && !filtered && sort === "rating" && !showAll
  const visible = previewOnly ? matches.filter(movie => mobileFilms.has(movie.id)) : matches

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
            {desktop && <FilterFields value={filters} invalid={invalidRange}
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
            if (badRange(draft)) return
            setFilters(draft)
            setMobileFilters(false)
          }}>
            <FilterFields value={draft} invalid={mobileRangeError}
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
            {countLabel(visible.length)}
          </Typography>
          {filters.country && <Chip label={"Страна: " + filters.country} onDelete={() => setFilters({ ...filters, country: "" })} />}
          <Box sx={{ display: { xs: "none", md: "block" } }}>{desktop && sortControl}</Box>
        </Stack>
        {visible.length ? <MovieGrid movies={visible} showFeatured /> : <Typography>Фильмы не найдены.</Typography>}
        {previewOnly && visible.length < matches.length &&
          <Button onClick={() => setShowAll(true)} color="secondary" sx={{ alignSelf: "start" }}>Показать ещё</Button>}
      </Stack>
    </Stack>
  )
}

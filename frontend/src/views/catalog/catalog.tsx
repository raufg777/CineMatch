"use client"

import {
  Box, Button, Card, Chip, Dialog, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography,
  useMediaQuery, useTheme,
} from "@mui/material"
import NextLink from "next/link"
import { useState } from "react"
import { MovieGrid, Poster, SearchPanel } from "@/widgets/movie-list/movie-components"
import catalogDemo from "../../../mocks/demo/catalog.json"
import { genres } from "@/entities/genre/model"
import { featuredId, moviePath, movies, type Movie } from "@/entities/movie/model"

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

function FeaturedFilm({ movie }: { movie: Movie }) {
  const [open, setOpen] = useState(false)
  const link = <Button component={NextLink} href={moviePath(movie.id)} variant="contained">Где смотреть</Button>

  return (
    <Card component="section" aria-label="Фильм года" elevation={0} sx={{
      p: { xs: 2, md: 3 }, height: { xs: 172, md: 312 }, overflow: "hidden", position: "relative",
      display: "grid", alignItems: "center", gridTemplateColumns: { xs: "90px minmax(0, 1fr)", md: "1fr" }, gap: { xs: 1.5, md: 0 },
      "&:hover .featured-synopsis, &:focus-within .featured-synopsis": { opacity: 1, maxHeight: 72, mt: 1 },
      "&:hover .featured-art, &:focus-within .featured-art": { transform: "scale(1.09)", opacity: 1 },
    }}>
      <Box sx={{ display: { md: "none" } }}><Poster movie={movie} /></Box>
      <Box aria-hidden="true" className="featured-art" sx={{
        position: "absolute", right: 0, top: 0, bottom: 0, width: "40.86%", display: { xs: "none", md: "block" },
        background: "url('/illustrations/featured-dune.webp') right center / cover no-repeat", transformOrigin: "right center",
        transition: "transform 400ms, opacity 400ms", "@media (prefers-reduced-motion: reduce)": { transition: "none" },
      }} />
      <Stack spacing={0.75} alignItems="start" sx={{ zIndex: 1, maxWidth: { md: 465 } }}>
        <Typography color="primary" variant="body2" fontWeight={700}>
          Фильм года<Box component="span" sx={{ display: { md: "none" } }}> · {movie.featuredYear}</Box>
        </Typography>
        <Typography variant="h2" sx={{ fontSize: { xs: 23, md: 32 }, lineHeight: { xs: "28px", md: "40px" },
          maxWidth: { xs: 205, md: "none" } }}>{movie.title}</Typography>
        <Stack direction="row" spacing={1} alignItems="center" sx={{ display: { xs: "none", md: "flex" } }}>
          <Typography variant="body2" color="text.secondary">{movie.year}</Typography>
          <Chip size="small" color="secondary" label={movie.genres[0]} />
        </Stack>
        <Typography className="featured-synopsis" color="text.secondary" sx={{
          display: { xs: "none", md: "block" }, opacity: 0, maxHeight: 0, overflow: "hidden",
          transition: "opacity 400ms, max-height 400ms", "@media (prefers-reduced-motion: reduce)": { transition: "none" },
        }}>{movie.description}</Typography>
        <Box sx={{ display: { xs: "none", md: "block" }, pt: 1 }}>{link}</Box>
        <Button variant="contained" onClick={() => setOpen(true)} sx={{ display: { md: "none" }, minHeight: 36 }}>Предпросмотр</Button>
      </Stack>
      <Dialog open={open} onClose={() => setOpen(false)} aria-labelledby="featured-title" fullWidth maxWidth="xs">
        <DialogTitle id="featured-title">{movie.title}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} alignItems="start">
            <Box sx={{ width: 120 }}><Poster movie={movie} /></Box>
            <Typography>{movie.description}</Typography>
            <Stack direction="row" flexWrap="wrap" gap={1}>
              {link}<Button color="secondary" onClick={() => setOpen(false)}>Закрыть</Button>
            </Stack>
          </Stack>
        </DialogContent>
      </Dialog>
    </Card>
  )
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
  const normalizedSearch = search.trim().toLocaleLowerCase("ru")
  const filtered = Object.values(filters).some(Boolean)
  const invalidRange = badRange(filters)
  const featured = movies.find(movie => movie.id === featuredId)
  const matches = movies.filter(movie => (
    movie.title.toLocaleLowerCase("ru").includes(normalizedSearch) &&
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

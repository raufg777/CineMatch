"use client"

import ChevronLeft from "@mui/icons-material/ChevronLeft"
import ChevronRight from "@mui/icons-material/ChevronRight"
import FilterList from "@mui/icons-material/FilterList"
import { Box, Button, Card, Chip, Dialog, DialogContent, DialogTitle, IconButton, InputBase, Stack, Typography } from "@mui/material"
import { RouterLink as NextLink } from "@/shared/ui/router-link"
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react"
import { moviePath, type Movie } from "@/entities/movie/model"
import { FavoriteButton } from "@/features/favorite-movie/favorite-button"

export function Poster({ movie }: { movie: Movie }) {
  if (!movie.poster) {
    return <Box aria-hidden="true" sx={{ width: "100%", aspectRatio: "2 / 3",
      borderRadius: 1, bgcolor: "background.default" }} />
  }
  return (
    <Box component="img" src={movie.poster} alt="" width={240} height={360} sx={{
      width: "100%", height: "auto", aspectRatio: "2 / 3", objectFit: "cover", display: "block",
      borderRadius: 1, bgcolor: "background.default",
    }} />
  )
}

export const formatRating = (rating: number) => rating.toFixed(1).replace(".", ",")

export function FeaturedFilm({ movie }: { movie: Movie }) {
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
        background: movie.id === "dune-part-two" ? "url('/illustrations/featured-dune.webp') right center / cover no-repeat" : "background.default",
        transformOrigin: "right center",
        transition: "transform 400ms, opacity 400ms", "@media (prefers-reduced-motion: reduce)": { transition: "none" },
      }}>
        {movie.id !== "dune-part-two" && movie.poster && <Box component="img" src={movie.poster} alt="" sx={{
          display: "block", width: "100%", height: "100%", objectFit: "cover", objectPosition: "center",
        }} />}
      </Box>
      <Stack spacing={0.75} alignItems="start" sx={{ zIndex: 1, maxWidth: { md: 465 } }}>
        <Typography color="primary" variant="body1" fontWeight={700} sx={{ fontSize: 20 }}>
          Фильм года<Box component="span" sx={{ display: { md: "none" } }}> · {movie.featuredYear}</Box>
        </Typography>
        <Typography variant="h2" sx={{ fontSize: { xs: 23, md: 32 }, lineHeight: { xs: "28px", md: "40px" },
          maxWidth: { xs: 205, md: "none" } }}>{movie.title}</Typography>
        <Stack direction="row" spacing={1} alignItems="center" sx={{ display: { xs: "none", md: "flex" } }}>
          <Typography variant="body2" color="text.secondary">{movie.year}</Typography>
          <Chip size="small" color="secondary" label={movie.genres[0]} />
        </Stack>
        {movie.description && <Typography className="featured-synopsis" color="text.secondary" sx={{
          display: { xs: "none", md: "block" }, opacity: 0, maxHeight: 0, overflow: "hidden",
          transition: "opacity 400ms, max-height 400ms", "@media (prefers-reduced-motion: reduce)": { transition: "none" },
        }}>{movie.description}</Typography>}
        <Box sx={{ display: { xs: "none", md: "block" }, pt: 1 }}>{link}</Box>
        <Button variant="contained" onClick={() => setOpen(true)} sx={{ display: { md: "none" }, minHeight: 36 }}>Предпросмотр</Button>
      </Stack>
      <Dialog open={open} onClose={() => setOpen(false)} aria-labelledby="featured-title" fullWidth maxWidth="xs">
        <DialogTitle id="featured-title">{movie.title}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} alignItems="start">
            <Box sx={{ width: 120 }}><Poster movie={movie} /></Box>
            {movie.description && <Typography>{movie.description}</Typography>}
            <Stack direction="row" flexWrap="wrap" gap={1}>
              {link}<Button color="secondary" onClick={() => setOpen(false)}>Закрыть</Button>
            </Stack>
          </Stack>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

export function MovieCard({ movie, compact = false, horizontal = false, showFeatured = false, allowFavorite = true,
  virtualized = false }: {
  movie: Movie
  compact?: boolean
  horizontal?: boolean
  showFeatured?: boolean
  allowFavorite?: boolean
  virtualized?: boolean
}) {
  const filmOfYear = showFeatured && movie.featuredYear !== undefined
  const sidePoster = { xs: compact || horizontal, md: horizontal }
  const compactWidth = horizontal ? 72 : 80
  return (
    <Stack component="article" sx={{ minWidth: 0, height: "100%" }}>
      <Card elevation={0} sx={{
        p: 2, position: "relative", display: "grid", gap: 2,
        gridTemplateColumns: { xs: sidePoster.xs ? compactWidth + "px minmax(0, 1fr)" : "minmax(0, 1fr)",
          md: sidePoster.md ? compactWidth + "px minmax(0, 1fr)" : "minmax(0, 1fr)" },
        alignItems: "start", alignContent: "start",
        minHeight: { xs: sidePoster.xs ? (horizontal ? 140 : 152) : 502, md: horizontal ? 140 : 502 },
        flex: 1,
      }}>
        <Box component={NextLink} href={moviePath(movie.id)} prefetch={virtualized ? false : undefined}
          aria-label={movie.title} tabIndex={-1}
          sx={{ display: "block", borderRadius: 1 }}>
          <Poster movie={movie} />
        </Box>
        {allowFavorite && (
          <Box sx={{
            position: "absolute",
            top: { xs: sidePoster.xs ? "50%" : 24, md: sidePoster.md ? "50%" : 24 },
            right: { xs: sidePoster.xs ? 14 : 24, md: sidePoster.md ? 14 : 24 },
            transform: { xs: sidePoster.xs ? "translateY(-50%)" : "none", md: sidePoster.md ? "translateY(-50%)" : "none" },
            "& .MuiIconButton-root": {
              width: { xs: 40, md: 36 }, height: { xs: 40, md: 36 },
              color: "text.primary", bgcolor: { xs: sidePoster.xs ? "transparent" : "#1D212B", md: "#1D212B" },
              "&[aria-pressed='true']": { bgcolor: "primary.main", color: "primary.contrastText" },
              "&:hover": { bgcolor: "#39334D" },
              "& .MuiSvgIcon-root": { fontSize: { xs: sidePoster.xs ? 22 : 20, md: 20 } },
            },
          }}><FavoriteButton movie={movie} /></Box>
        )}
        <Stack spacing={0.5} sx={{ minWidth: 0, pt: { xs: sidePoster.xs ? 0.75 : 0, md: sidePoster.md ? 1 : 0 },
          pr: { xs: sidePoster.xs && allowFavorite ? 4.5 : 0, md: sidePoster.md && allowFavorite ? 4.5 : 0 } }}>
          <Typography component={NextLink} href={moviePath(movie.id)} prefetch={virtualized ? false : undefined}
            color="text.primary" noWrap={!compact && !horizontal}
            title={movie.title}
            sx={{ fontWeight: 700, textDecoration: "none", fontSize: { xs: sidePoster.xs ? 16 : 26, md: sidePoster.md ? 16 : 26 },
              lineHeight: { xs: sidePoster.xs ? "24px" : "34px", md: sidePoster.md ? "24px" : "34px" },
              "&:hover": { textDecoration: "underline" }, ...(compact && { overflow: "hidden", textOverflow: "ellipsis",
                whiteSpace: { xs: "normal", md: "nowrap" } }),
              ...(virtualized && { display: { xs: "-webkit-box", md: "block" },
                WebkitBoxOrient: "vertical", WebkitLineClamp: 2 }) }}>
            {movie.title}
          </Typography>
          <Stack direction={{ xs: sidePoster.xs ? "column" : "row", md: sidePoster.md ? "column" : "row" }}
            sx={{ justifyContent: "space-between", alignItems: { xs: sidePoster.xs ? "start" : "center", md: sidePoster.md ? "start" : "center" } }}>
            <Typography color="text.secondary" variant="body2">{movie.year}</Typography>
            {!horizontal && movie.externalRating !== undefined && (
              <Typography color="primary" variant="body2" sx={{ whiteSpace: "nowrap" }}>Внешний рейтинг {formatRating(movie.externalRating)}</Typography>
            )}
          </Stack>
          <Stack direction="row" flexWrap="wrap" useFlexGap gap={0.5}>
            {filmOfYear && <Chip label="Фильм года" size="small" sx={{ bgcolor: "#3A2D1D", color: "primary.main" }} />}
            {movie.genres[0] && <Chip label={movie.genres[0]} color="secondary" size="small" />}
          </Stack>
        </Stack>
      </Card>
    </Stack>
  )
}

export function MovieGrid({ movies, showFeatured = false, mobileOrder }: {
  movies: readonly Movie[]
  showFeatured?: boolean
  mobileOrder?: readonly string[]
}) {
  return (
    <Box sx={{ display: "grid", gap: { xs: 1.5, md: 3 },
      gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", md: "repeat(4, minmax(0, 1fr))" } }}>
      {movies.map(movie => (
        <Box key={movie.id} sx={{ order: { xs: mobileOrder?.indexOf(movie.id) ?? 0, md: 0 }, minWidth: 0 }}>
          <MovieCard movie={movie} compact showFeatured={showFeatured} />
        </Box>
      ))}
    </Box>
  )
}

export function MovieRail({ movies, endLink }: {
  movies: readonly Movie[]
  endLink?: { href: string; label: string; actionLabel: string }
}) {
  const railId = useId()
  const railRef = useRef<HTMLDivElement>(null)
  const [controls, setControls] = useState({ previous: false, next: false })
  const tileCount = movies.length + Number(Boolean(endLink))
  const measure = useCallback(() => {
    const rail = railRef.current
    if (!rail) return
    const previous = rail.scrollLeft > 1
    const next = rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 1
    setControls(current => current.previous === previous && current.next === next ? current : { previous, next })
  }, [])

  useEffect(() => {
    const rail = railRef.current
    if (!rail) return
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(rail)
    if (rail.firstElementChild) observer.observe(rail.firstElementChild)
    return () => observer.disconnect()
  }, [measure, tileCount])

  function scroll(direction: -1 | 1) {
    const rail = railRef.current
    const [first, second] = Array.from(rail?.children ?? [])
    if (!rail || !first || !second) return
    const step = second.getBoundingClientRect().left - first.getBoundingClientRect().left
    rail.scrollBy({
      left: direction * step,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    })
  }

  const arrowStyle = {
    position: "absolute", top: "50%", transform: "translateY(-50%)", color: "text.primary",
    bgcolor: "background.paper", border: 1, borderColor: "divider", boxShadow: 3,
    "&:hover": { bgcolor: "#39334D" },
  } as const

  return (
    <Box sx={{ position: "relative", minWidth: 0 }}>
      <Box ref={railRef} id={railId} onScroll={measure}
        sx={{ display: "grid", gridAutoFlow: "column", gridAutoColumns: { xs: "272px", md: "calc((100% - 72px) / 4)" },
        gap: { xs: 1.5, md: 3 }, overflowX: "auto", scrollSnapType: "x proximity", scrollbarWidth: "none",
        "& > *": { scrollSnapAlign: "start" }, "&::-webkit-scrollbar": { display: "none" } }}>
        {movies.map(movie => <MovieCard key={movie.id} movie={movie} />)}
        {endLink && (
          <Card component={NextLink} elevation={0} href={endLink.href} sx={{
            display: "grid", placeItems: "center", textDecoration: "none", p: 2, minHeight: 502,
            bgcolor: "background.paper", border: 1, borderColor: "divider",
            "&:hover": { borderColor: "secondary.main", bgcolor: "#272C36" },
          }}>
            <Stack spacing={2} alignItems="center" textAlign="center">
              <Typography variant="h2" component="span">{endLink.label}</Typography>
              <Typography variant="button" component="span" color="secondary" sx={{
                display: "inline-flex", alignItems: "center", gap: 0.5, px: 2, py: 0.75,
                border: 1, borderColor: "secondary.main", borderRadius: 1,
              }}>
                {endLink.actionLabel}<ChevronRight fontSize="small" />
              </Typography>
            </Stack>
          </Card>
        )}
      </Box>
      {controls.previous && (
        <IconButton aria-label="Предыдущие фильмы" aria-controls={railId} onClick={() => scroll(-1)}
          sx={{ ...arrowStyle, left: { xs: 4, md: -20 } }}>
          <ChevronLeft />
        </IconButton>
      )}
      {controls.next && (
        <IconButton aria-label="Следующие фильмы" aria-controls={railId} onClick={() => scroll(1)}
          sx={{ ...arrowStyle, right: { xs: 4, md: -20 } }}>
          <ChevronRight />
        </IconButton>
      )}
    </Box>
  )
}

export function SearchPanel({ catalog = false, query = "", onSearch, onFilters, filtersOpen }: {
  catalog?: boolean
  query?: string
  onSearch?: (value: string) => void
  onFilters?: () => void
  filtersOpen?: boolean
}) {
  const fieldId = useId()
  const filterStyles = {
    flexShrink: 0, height: { xs: 44, md: 36 }, bgcolor: { xs: "background.paper", md: "transparent" },
    border: { xs: "1px solid", md: 0 }, borderColor: "divider", borderRadius: 1,
    minWidth: { xs: 44, md: 64 }, px: { xs: 0.75, md: 1 },
  } as const
  const filterIcon = <>
    <FilterList sx={{ display: { md: "none" }, fontSize: 20 }} />
    <Box component="span" sx={{ display: { xs: "none", md: "inline" } }}>Фильтры</Box>
  </>
  return (
    <Stack component="form" action="/catalog" method="get" direction="row" spacing={1}
      onSubmit={onSearch && ((event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        onSearch(String(new FormData(event.currentTarget).get("q") ?? ""))
      })}
      sx={{ width: "100%", maxWidth: { md: catalog ? 815 : 704 }, alignItems: "center" }}>
      <InputBase id={fieldId} name="q" defaultValue={query} placeholder="Поиск по названию"
        inputProps={{ "aria-label": "Поиск по названию" }}
        sx={{ bgcolor: "background.paper", border: 1, borderColor: "divider", borderRadius: 1,
          minWidth: 0, flex: 1, height: { xs: 44, md: 40 }, px: 1.5, fontSize: { xs: 16, md: 14 },
          "&:focus-within": { borderColor: "secondary.main" }, "& input::placeholder": { opacity: 1, color: "text.secondary" } }} />
      <Button type="submit" variant="contained" sx={{ minHeight: 36, flexShrink: 0 }}>Найти</Button>
      {onFilters
        ? <Button aria-label="Фильтры" aria-expanded={filtersOpen} onClick={onFilters} color="secondary" sx={filterStyles}>{filterIcon}</Button>
        : <Button component={NextLink} href="/catalog?filters=1" aria-label="Фильтры" color="secondary" sx={filterStyles}>{filterIcon}</Button>}
    </Stack>
  )
}

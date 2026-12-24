"use client"

import ChevronLeft from "@mui/icons-material/ChevronLeft"
import { Alert, Box, Button, Card, Chip, Stack, Typography } from "@mui/material"
import { RouterLink as NextLink } from "@/shared/ui/router-link"
import { useState } from "react"
import { MovieCard, Poster, formatRating } from "@/widgets/movie-list/movie-components"
import { GuestAccessPrompt } from "@/features/demo-session/guest-access-prompt"
import { FavoriteButton } from "@/features/favorite-movie/favorite-button"
import { UserRating } from "@/features/rate-movie/user-rating"
import type { Movie } from "@/entities/movie/model"
import { useSession } from "@/features/demo-session/session"
import { apiStatus } from "@/shared/api/backend"

function MovieRatings({ movie }: { movie: Movie }) {
  return (
    <Stack spacing={{ xs: 1, md: 3 }}>
      <Stack direction={{ xs: "column", md: "row" }} spacing={1} alignItems={{ xs: "start", md: "center" }}>
        <Typography color="text.secondary" variant="body2">
          {movie.year}{movie.country && ` · ${movie.country}`}
        </Typography>
        <Stack direction="row" flexWrap="wrap" gap={0.5}>
          {movie.genres.map(genre => <Chip key={genre} label={genre} size="small" color="secondary" />)}
        </Stack>
      </Stack>
      <Stack spacing={{ xs: 1, md: 3 }} sx={{ flexDirection: { xs: "column-reverse", md: "column" },
        gap: { xs: 1, md: 3 }, "& > *": { m: "0 !important" } }}>
        {movie.averageRating !== undefined && (
          <Stack spacing={0.5} sx={{ flexDirection: { xs: "column-reverse", md: "column" }, gap: { xs: 0.5, md: 0 },
            "& > *": { m: "0 !important" } }}>
            <Typography fontWeight={700} color="primary" sx={{ fontSize: { xs: 20, md: 26 }, lineHeight: { xs: "26px", md: "34px" } }}>
              {formatRating(movie.averageRating)} / 10
            </Typography>
            <Typography variant="body2" color="text.secondary">Средняя оценка CineMatch</Typography>
          </Stack>
        )}
        {movie.externalRating !== undefined && (
          <Typography variant="body2" color="primary">
            <Box component="span" sx={{ display: { md: "none" } }}>Внешний рейтинг {formatRating(movie.externalRating)}</Box>
            <Box component="span" sx={{ display: { xs: "none", md: "inline" } }}>
              <b>{formatRating(movie.externalRating)} / 10</b>
              <Box component="span" sx={{ ml: 1, color: "text.secondary" }}>Внешний рейтинг</Box>
            </Box>
          </Typography>
        )}
      </Stack>
    </Stack>
  )
}

function WatchServices({ movie }: { movie: Movie }) {
  const google = "https://www.google.com/search?q=" +
    encodeURIComponent(`"${movie.title}" ${movie.year} смотреть онлайн бесплатно легально`)
  return (
    <Stack spacing={1.5} component="section">
      <Typography variant="h2" sx={{ fontSize: { xs: 26, md: 20 }, lineHeight: { xs: "34px", md: "24px" } }}>
        Где смотреть в России
      </Typography>
      {movie.services?.length ? movie.services.map(service => (
        <Card elevation={0} key={service.url} sx={{ p: 2, minHeight: 82, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
          <Stack spacing={0.25}>
            <Typography sx={{ fontSize: 20, lineHeight: "24px", fontWeight: 700 }}>{service.name}</Typography>
            <Typography color="text.secondary" variant="body2">Внешний сервис</Typography>
          </Stack>
          <Button href={service.url} aria-label={"Открыть сервис " + service.name} color="secondary"
            sx={{ px: { xs: 0.5, md: 1 }, whiteSpace: "nowrap" }}>Открыть сервис</Button>
        </Card>
      )) : (
        <Card elevation={0} sx={{ p: 2 }}>
          <Typography variant="body2" color="text.secondary">Нет сведений о просмотре в выбранном регионе.</Typography>
          <Button href={google} color="secondary" sx={{ mt: 1 }}>Найти в Google</Button>
        </Card>
      )}
    </Stack>
  )
}

export function MovieDetail({ movie, related }: { movie: Movie; related: Movie[] }) {
  const { account, ready, failed, toggleSavedFilm } = useSession()
  const [prompt, setPrompt] = useState(false)
  const [average, setAverage] = useState<number>()
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const inWatchLater = account?.watchLater.includes(movie.id) ?? false

  return (
    <Stack spacing={3} data-screen="film">
      <Button component={NextLink} href="/catalog" color="secondary" startIcon={<ChevronLeft />}
        sx={{ alignSelf: "start", height: { xs: 44, md: 32 }, minHeight: { md: 32 }, px: 1,
          "& .MuiButton-startIcon": { display: { xs: "none", md: "inherit" } } }}>К каталогу</Button>
      <Box sx={{
        display: "grid", alignItems: "start", gap: { xs: "16px", md: 3 },
        gridTemplateColumns: { xs: "112px minmax(0, 1fr)", md: "minmax(150px, 240px) minmax(0, 1fr) minmax(290px, 360px)" },
        gridTemplateAreas: {
          xs: '\"title title\" \"poster metadata\" \"description description\" \"watch watch\" \"rating rating\" \"services services\"',
          md: '\"poster info side\"',
        },
      }}>
        <Box sx={{ gridArea: "poster" }}><Poster movie={movie} /></Box>
        <Stack spacing={3} useFlexGap sx={{ gridArea: { md: "info" }, display: { xs: "contents", md: "flex" } }}>
          <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1}
            sx={{ gridArea: { xs: "title", md: "auto" }, minHeight: { xs: 48, md: 40 } }}>
            <Stack spacing={0.5}>
              {movie.featuredYear !== undefined && <Typography color="primary" variant="body2" fontWeight={700}>Фильм года · {movie.featuredYear}</Typography>}
              <Typography variant="h1">{movie.title}</Typography>
            </Stack>
            <Box sx={{ flexShrink: 0, display: { xs: "none", lg: "block" } }}><FavoriteButton movie={movie} detailed /></Box>
            <Box sx={{ flexShrink: 0, display: { xs: "block", lg: "none" }, "& .MuiIconButton-root": { bgcolor: "background.paper", color: "text.primary" } }}>
              <FavoriteButton movie={movie} />
            </Box>
          </Stack>
          <Box sx={{ gridArea: { xs: "metadata", md: "auto" }, minHeight: { xs: 170, md: 0 } }}>
            <MovieRatings movie={{ ...movie, averageRating: average ?? movie.averageRating }} />
          </Box>
          <Stack spacing={1} sx={{ gridArea: { xs: "description", md: "auto" }, minHeight: { xs: movie.description ? 138 : 0, md: 0 } }}>
            <Typography variant="h2" sx={{ fontSize: { xs: 26, md: 20 }, lineHeight: { xs: "34px", md: "24px" } }}>Описание</Typography>
            <Typography color={movie.description ? "text.primary" : "text.secondary"}
              sx={{ fontSize: { xs: 16, md: 14 }, lineHeight: { xs: "24px", md: "20px" } }}>
              {movie.description ?? "Описание пока недоступно."}
            </Typography>
          </Stack>
          <Box sx={{ gridArea: { xs: "watch", md: "auto" }, mt: { xs: 1, md: 0 } }}>
            <Button variant="outlined" color="secondary" aria-pressed={inWatchLater}
              disabled={!ready || failed} loading={saving} onClick={async () => {
              if (!account) { setPrompt(true); return }
              setSaving(true)
              setSaveError(false)
              try {
                await toggleSavedFilm("watchLater", movie.id)
              } catch (error) {
                if (apiStatus(error) === 401) setPrompt(true)
                else setSaveError(true)
              } finally {
                setSaving(false)
              }
            }}>{inWatchLater ? "В папке «Посмотреть позже»" : "Посмотреть позже"}</Button>
            {saveError && <Alert severity="error">Не удалось изменить список. Попробуйте ещё раз.</Alert>}
          </Box>
        </Stack>
        <Stack spacing={2} useFlexGap sx={{ gridArea: { md: "side" }, display: { xs: "contents", md: "flex" } }}>
          <Box sx={{ gridArea: { xs: "rating", md: "auto" }, mt: { xs: 1, md: 0 } }}><UserRating movie={movie} onAverage={setAverage} /></Box>
          <Box sx={{ gridArea: { xs: "services", md: "auto" }, mt: { xs: 1, md: 0 } }}><WatchServices movie={movie} /></Box>
        </Stack>
      </Box>
      {!!related.length && (
        <Stack spacing={2} sx={{ display: { xs: "none", md: "flex" } }} component="section">
          <Typography variant="h2">Похожие фильмы</Typography>
          <Box sx={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 3 }}>
            {related.map(film => <MovieCard key={film.id} movie={film} horizontal allowFavorite={false} />)}
          </Box>
        </Stack>
      )}
      {prompt && <GuestAccessPrompt movie={movie} onClose={() => setPrompt(false)} />}
    </Stack>
  )
}

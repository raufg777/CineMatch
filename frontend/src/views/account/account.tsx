"use client"

import { Alert, Box, Button, Card, Skeleton, Snackbar, Stack, Tab, Tabs, Typography } from "@mui/material"
import { RouterLink as NextLink } from "@/shared/ui/router-link"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { SignInLink } from "@/features/demo-session/auth"
import { GenrePicker } from "@/features/genre-preferences/genre-picker"
import { MovieCard, MovieGrid, Poster } from "@/widgets/movie-list/movie-components"
import { UserRating } from "@/features/rate-movie/user-rating"
import { moviePath, type Movie } from "@/entities/movie/model"
import { useSession } from "@/features/demo-session/session"
import { apiStatus, backendRequest, movieApiPath, type AccountData } from "@/shared/api/backend"
import { PageError, PageLoading } from "@/shared/ui/page-status"

const tabs = ["Данные аккаунта", "Избранное", "Оценённые фильмы", "Жанровые предпочтения", "Посмотреть позже"]

function Preferences({ genres, initial }: { genres: string[]; initial: string[] }) {
  const { saveGenres } = useSession()
  const [selected, setSelected] = useState(initial)
  const [saved, setSaved] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)

  return (
    <Stack spacing={2} alignItems="start">
      <GenrePicker genres={genres} selected={selected} onChange={value => { setSelected(value); setSaved(false); setError(false) }} />
      <Button variant="contained" loading={pending} onClick={async () => {
        setPending(true)
        setError(false)
        try {
          await saveGenres(selected)
          setSaved(true)
        } catch {
          setError(true)
        } finally {
          setPending(false)
        }
      }}>{error ? "Повторить" : "Сохранить жанры"}</Button>
      {error && <Alert severity="error">Не удалось сохранить жанры.</Alert>}
      {saved && <Alert severity="success">Жанры сохранены</Alert>}
    </Stack>
  )
}

export function Account({ genres }: { genres: string[] }) {
  const { account, ready, failed, reload } = useSession()
  if (!ready) return <Skeleton variant="rounded" height={220} aria-label="Загрузка кабинета" />
  if (failed) return <PageError onRetry={reload} />
  if (!account) return <Stack spacing={2}><Typography variant="h1">Личный кабинет</Typography>
    <Typography>Войдите в аккаунт, чтобы открыть личный кабинет.</Typography><SignInLink /></Stack>
  return <SignedInAccount key={account.email} account={account} genres={genres} />
}

function SignedInAccount({ account, genres }: { account: AccountData; genres: string[] }) {
  const { removed, logout, toggleSavedFilm } = useSession()
  const router = useRouter()
  const [tab, setTab] = useState(0)
  const [retry, setRetry] = useState(0)
  const [actionError, setActionError] = useState(false)
  const [pending, setPending] = useState(false)
  const [undoMovie, setUndoMovie] = useState<Movie>()
  const ids = tab === 1 ? [...account.favorites, ...removed.favorites] :
    tab === 2 ? Object.keys(account.ratings) :
    tab === 4 ? account.watchLater : []
  const key = [...new Set(ids)].sort().join(",")
  const [result, setResult] = useState<{ key: string; retry: number; movies: Movie[] | null }>()

  useEffect(() => {
    if (!key) return
    const controller = new AbortController()
    Promise.all(key.split(",").map(async id => {
      try {
        return await backendRequest<Movie>(movieApiPath(id), { signal: controller.signal })
      } catch (error) {
        if (apiStatus(error) === 404) return null
        throw error
      }
    })).then(items => {
      if (!controller.signal.aborted) setResult({ key, retry, movies: items.filter(movie => movie !== null) })
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ key, retry, movies: null })
    })
    return () => controller.abort()
  }, [key, retry])

  const loaded = key ? result?.key === key && result.retry === retry ? result.movies : undefined : []
  const movies = loaded ?? []

  async function runAction(action: () => Promise<void>) {
    setPending(true)
    setActionError(false)
    try {
      await action()
    } catch {
      setActionError(true)
    } finally {
      setPending(false)
    }
  }

  return (
    <Stack spacing={3} data-screen="account">
      <Stack direction="row" alignItems="center" justifyContent="space-between" gap={2}>
        <Typography variant="h1">Личный кабинет</Typography>
        <Button color="secondary" variant="outlined" loading={pending} onClick={() => runAction(async () => {
          await logout()
          router.push("/")
        })} sx={{ flexShrink: 0 }}>
          Выйти
        </Button>
      </Stack>
      {actionError && <Alert severity="error">Не удалось выполнить действие. Попробуйте ещё раз.</Alert>}
      <Tabs value={tab} onChange={(_, value: number) => setTab(value)} aria-label="Разделы личного кабинета"
        sx={{ bgcolor: "background.paper", borderRadius: 1, p: { xs: 0.5, md: 0 },
          "& .MuiTabs-list": { flexWrap: "wrap" }, "& .MuiTab-root": {
          flex: { xs: "0 0 50%", sm: "0 0 auto" }, px: { xs: 0.25, md: 1.5 },
          py: 0, textTransform: "none", whiteSpace: "nowrap",
          minHeight: { xs: 44, md: 42 }, minWidth: 0, lineHeight: "20px", letterSpacing: 0,
          "@media (max-width: 359px)": { whiteSpace: "normal" },
          "&:hover": { bgcolor: "action.hover" },
          "&.Mui-selected": { color: "text.primary", boxShadow: "inset 0 -2px #FFC46A" },
        }, "& .MuiTabs-indicator": { display: "none" } }}>
        {tabs.map((label, index) => <Tab key={label} id={`account-tab-${index}`} aria-controls={`account-panel-${index}`} label={label} />)}
      </Tabs>
      <Box role="tabpanel" id={`account-panel-${tab}`} aria-labelledby={`account-tab-${tab}`} tabIndex={0}>
        {loaded === undefined && <PageLoading />}
        {loaded === null && <PageError onRetry={() => setRetry(value => value + 1)} />}
        {tab === 0 && (
          <Card elevation={0} sx={{ maxWidth: 576, p: { xs: 2, md: 3 } }}>
            <Stack spacing={1.5}>
              <Typography variant="h2">Данные аккаунта</Typography>
              <Stack spacing={0.5}>
                <Typography color="text.secondary" variant="body2">Имя пользователя</Typography>
                <Typography>{account.name}</Typography>
              </Stack>
              <Stack spacing={1.5}>
                <Typography color="text.secondary" variant="body2">Электронная почта</Typography>
                <Typography>{account.email}</Typography>
              </Stack>
            </Stack>
          </Card>
        )}
        {tab === 1 && loaded && (movies.length ? (
          <Stack spacing={2}>
            <MovieGrid movies={movies} />
            {!!removed.favorites.length && (
              <Typography role="status" variant="body2" color="text.secondary">
                Нажмите на сердечко, чтобы вернуть фильм в избранное.
              </Typography>
            )}
          </Stack>
        ) : <Typography>Избранное пока пусто.</Typography>)}
        {tab === 2 && loaded && (movies.length ? (
          <Stack spacing={2}>
            {movies.map(movie => (
              <Card key={movie.id} elevation={0} sx={{ p: 2 }}>
                <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "272px 360px" }, gap: 2 }}>
                  <MovieCard movie={movie} horizontal allowFavorite={false} />
                  <UserRating movie={movie} />
                </Box>
              </Card>
            ))}
          </Stack>
        ) : <Typography>Вы ещё не оценивали фильмы.</Typography>)}
        {tab === 3 && <Preferences genres={genres} initial={account.genres} />}
        {tab === 4 && loaded && (movies.length ? (
          <Stack spacing={2}>
            {movies.map(movie => (
              <Card key={movie.id} elevation={0} sx={{ p: 2 }}>
                <Stack direction="row" alignItems="center" gap={2}>
                  <Box sx={{ width: { xs: 72, md: 88 }, flexShrink: 0 }}><Poster movie={movie} /></Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    {movie.featuredYear !== undefined && <Typography color="primary" variant="body2">Фильм года</Typography>}
                    <Button component={NextLink} href={moviePath(movie.id)} sx={{ pl: 0 }}>{movie.title}</Button>
                    <Typography color="text.secondary" variant="body2">{movie.year}</Typography>
                  </Box>
                  <Button color="secondary" disabled={pending} onClick={() => runAction(async () => {
                    await toggleSavedFilm("watchLater", movie.id)
                    setUndoMovie(movie)
                  })}>
                    Убрать из папки
                  </Button>
                </Stack>
              </Card>
            ))}
          </Stack>
        ) : <Typography>В папке «Посмотреть позже» пока нет фильмов.</Typography>)}
      </Box>
      <Snackbar key={undoMovie?.id} open={Boolean(undoMovie)} autoHideDuration={6000} onClose={() => setUndoMovie(undefined)}
        message="Фильм убран из папки"
        action={<Button color="secondary" disabled={pending} onClick={() => runAction(async () => {
          if (!undoMovie) return
          await toggleSavedFilm("watchLater", undoMovie.id)
          setUndoMovie(undefined)
        })}>Вернуть в папку</Button>} />
    </Stack>
  )
}

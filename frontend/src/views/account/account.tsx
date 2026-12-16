"use client"

import { Alert, Box, Button, Card, Skeleton, Stack, Tab, Tabs, Typography } from "@mui/material"
import NextLink from "next/link"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { SignInLink } from "@/features/demo-session/auth"
import { GenrePicker } from "@/features/genre-preferences/genre-picker"
import { MovieCard, MovieGrid, Poster } from "@/widgets/movie-list/movie-components"
import { UserRating } from "@/features/rate-movie/user-rating"
import { featuredId, moviePath, movies } from "@/entities/movie/model"
import { useDemoSession } from "@/features/demo-session/session"

const tabs = ["Данные аккаунта", "Избранное", "Оценённые фильмы", "Жанровые предпочтения", "Посмотреть позже"]

function Preferences({ initial }: { initial: string[] }) {
  const { account, update } = useDemoSession()
  const [selected, setSelected] = useState(initial)
  const [saved, setSaved] = useState(false)

  return (
    <Stack spacing={2} alignItems="start">
      <GenrePicker selected={selected} onChange={value => { setSelected(value); setSaved(false) }} />
      <Button variant="contained" onClick={() => {
        if (!account) return
        update({ ...account, genres: selected })
        setSaved(true)
      }}>Сохранить жанры</Button>
      {saved && <Alert severity="success">Жанры сохранены</Alert>}
    </Stack>
  )
}

export function Account() {
  const { account, ready, removed, logout, toggleSavedFilm } = useDemoSession()
  const router = useRouter()
  const [tab, setTab] = useState(0)

  if (!ready) return <Skeleton variant="rounded" height={220} aria-label="Загрузка кабинета" />
  if (!account) return <Stack spacing={2}><Typography variant="h1">Личный кабинет</Typography><SignInLink /></Stack>
  const favorites = movies.filter(movie => account.favorites.includes(movie.id) || removed.favorites.includes(movie.id))
  const rated = movies.filter(movie => account.ratings[movie.id] !== undefined)
  const watchLater = movies.filter(movie => account.watchLater.includes(movie.id) || removed.watchLater.includes(movie.id))

  return (
    <Stack spacing={3} data-screen="account">
      <Stack direction="row" alignItems="center" justifyContent="space-between" gap={2}>
        <Typography variant="h1">Личный кабинет</Typography>
        <Button color="secondary" variant="outlined" onClick={() => { logout(); router.push("/") }} sx={{ flexShrink: 0 }}>
          Выйти
        </Button>
      </Stack>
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
        {tab === 1 && (favorites.length ? (
          <Stack spacing={2}>
            <MovieGrid movies={favorites} />
            {!!removed.favorites.length && (
              <Typography role="status" variant="body2" color="text.secondary">
                Нажмите на сердечко, чтобы вернуть фильм в избранное.
              </Typography>
            )}
          </Stack>
        ) : <Typography>Избранное пока пусто.</Typography>)}
        {tab === 2 && (rated.length ? (
          <Stack spacing={2}>
            {rated.map(movie => (
              <Card key={movie.id} elevation={0} sx={{ p: 2 }}>
                <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "272px 360px" }, gap: 2 }}>
                  <MovieCard movie={movie} horizontal allowFavorite={false} />
                  <UserRating movie={movie} />
                </Box>
              </Card>
            ))}
          </Stack>
        ) : <Typography>Вы ещё не оценивали фильмы.</Typography>)}
        {tab === 3 && <Preferences initial={account.genres} />}
        {tab === 4 && (watchLater.length ? (
          <Stack spacing={2}>
            {watchLater.map(movie => (
              <Card key={movie.id} elevation={0} sx={{ p: 2 }}>
                <Stack direction="row" alignItems="center" gap={2}>
                  <Box sx={{ width: { xs: 72, md: 88 }, flexShrink: 0 }}><Poster movie={movie} /></Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    {movie.id === featuredId && <Typography color="primary" variant="body2">Фильм года</Typography>}
                    <Button component={NextLink} href={moviePath(movie.id)} sx={{ pl: 0 }}>{movie.title}</Button>
                    <Typography color="text.secondary" variant="body2">{movie.year}</Typography>
                  </Box>
                  <Button color="secondary" onClick={() => toggleSavedFilm("watchLater", movie.id)}>
                    {account.watchLater.includes(movie.id) ? "Убрать из папки" : "Вернуть в папку"}
                  </Button>
                </Stack>
              </Card>
            ))}
          </Stack>
        ) : <Typography>В папке «Посмотреть позже» пока нет фильмов.</Typography>)}
      </Box>
    </Stack>
  )
}

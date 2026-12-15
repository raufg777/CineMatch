"use client"

import { Button, Skeleton, Stack, Typography } from "@mui/material"
import NextLink from "next/link"
import { MovieGrid, MovieRail } from "@/widgets/movie-list/movie-components"
import recommendationsDemo from "../../../mocks/demo/recommendations.json"
import { filmsByIds, movies, popularMovies } from "@/entities/movie/model"
import { useDemoSession, type DemoAccount } from "@/features/demo-session/session"

function selection(account: DemoAccount | null) {
  if (!account) {
    return { title: "Популярные фильмы", description: "Войдите, чтобы получить персональные рекомендации.", movies: filmsByIds(recommendationsDemo.guestDesktopFilmIds) }
  }
  if (Object.keys(account.ratings).length) {
    return {
      title: "Персональные рекомендации", description: "Подборка на основе ваших оценок.",
      movies: filmsByIds(recommendationsDemo.personalFilmIds).filter(movie => account.ratings[movie.id] === undefined),
    }
  }
  if (account.genres.length) {
    return { title: "По любимым жанрам", description: "Подборка по выбранным жанрам.",
      movies: movies.filter(movie => movie.genres.some(genre => account.genres.includes(genre))) }
  }
  return { title: "Популярные фильмы", description: "Начальная подборка по популярности.", movies: popularMovies }
}

export function Recommendations({ rail = false }: { rail?: boolean }) {
  const { account, ready } = useDemoSession()
  const result = selection(account)

  if (rail) {
    return (
      <Stack component="section" spacing={{ xs: 1.5, md: 3 }}>
        <Typography variant="h2">{account ? result.title : "Рекомендации"}</Typography>
        {!ready ? <Skeleton variant="rounded" height={180} aria-label="Загрузка рекомендаций" /> : account ? (
          result.movies.length
            ? <MovieRail movies={result.movies.slice(0, 6)}
                endLink={{ href: "/recommendations", label: "Все рекомендации", actionLabel: "К рекомендациям" }} />
            : <Typography>В подборке пока нет фильмов.</Typography>
        ) : <Typography variant="body2" color="text.secondary">Войдите, чтобы получить персональную подборку.</Typography>}
        <Button component={NextLink} href="/recommendations" color="secondary" sx={{
          alignSelf: "start", minHeight: 36, px: 1, display: { md: account ? "none" : "inline-flex" },
        }}>Все рекомендации</Button>
      </Stack>
    )
  }

  return (
    <Stack component="section" spacing={3} data-screen="recommendations">
      <Typography variant="h1">Рекомендации</Typography>
      {!ready ? <Skeleton variant="rounded" height={180} aria-label="Загрузка рекомендаций" /> : (
        <>
          <Stack spacing={1}>
            <Typography variant="body2" color="text.secondary">{result.description}</Typography>
            {!account && <Button component={NextLink} href="/login" color="secondary" sx={{ alignSelf: "start", minHeight: 36, px: 1 }}>Войти</Button>}
          </Stack>
          {result.movies.length
            ? <MovieGrid movies={result.movies.slice(0, 4)} mobileOrder={!account ? popularMovies.slice(0, 4).map(movie => movie.id) : undefined} />
            : <Typography>В подборке пока нет фильмов.</Typography>}
        </>
      )}
    </Stack>
  )
}

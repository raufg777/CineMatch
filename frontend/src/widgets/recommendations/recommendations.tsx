"use client"

import { Button, Skeleton, Stack, Typography } from "@mui/material"
import { RouterLink as NextLink } from "@/shared/ui/router-link"
import { useEffect, useState } from "react"
import { MovieRail } from "@/widgets/movie-list/movie-components"
import { MoviePageLoader, useMoviePages } from "@/widgets/movie-list/movie-pagination"
import { VirtualMovieGrid } from "@/widgets/movie-list/virtual-movie-grid"
import { useSession } from "@/features/demo-session/session"
import { backendRequest, type RecommendationPage } from "@/shared/api/backend"
import { PageError } from "@/shared/ui/page-status"

const titles: Record<RecommendationPage["strategy"], string> = {
  content: "По вашим высоким оценкам",
  hybrid: "По вашим высоким оценкам",
  genres: "По любимым жанрам",
  popularity: "Популярные фильмы",
}

async function fetchRecommendations(path: string, init?: RequestInit) {
  const { items, ...page } = await backendRequest<RecommendationPage>(path, init)
  return { ...page, items: items.map(item => item.movie) }
}

function RecommendationResults({ rail }: { rail: boolean }) {
  const path = `/me/recommendations?limit=${rail ? 6 : 50}`
  const [retry, setRetry] = useState(0)
  const [result, setResult] = useState<{
    path: string; retry: number; data: Awaited<ReturnType<typeof fetchRecommendations>> | null
  }>()
  useEffect(() => {
    const controller = new AbortController()
    fetchRecommendations(path, { signal: controller.signal }).then(
      data => { if (!controller.signal.aborted) setResult({ path, retry, data }) },
      () => { if (!controller.signal.aborted) setResult({ path, retry, data: null }) },
    )
    return () => controller.abort()
  }, [path, retry])

  const initial = result?.path === path && result.retry === retry ? result.data : undefined
  const { page, hasMore, pending, error, loadMore } = useMoviePages(path, initial, fetchRecommendations)
  const title = page ? titles[page.strategy] : "Рекомендации"

  return (
    <>
      {rail && <Typography variant="h2">{title}</Typography>}
      {page === undefined ? <Skeleton variant="rounded" height={180} aria-label="Загрузка рекомендаций" />
        : page === null ? <PageError onRetry={() => setRetry(value => value + 1)} /> : (
          <>
            {!rail && <Typography variant="body2" color="text.secondary">{title}</Typography>}
            {!page.items.length ? <Typography>В подборке пока нет фильмов.</Typography>
              : rail ? <MovieRail movies={page.items} /> : <VirtualMovieGrid movies={page.items} />}
            {!rail && hasMore && <MoviePageLoader pending={pending} error={error} loadMore={loadMore} />}
          </>
        )}
    </>
  )
}

export function Recommendations({ rail = false }: { rail?: boolean }) {
  const { account, ready, failed, reload } = useSession()
  const showResults = ready && !failed && account

  return (
    <Stack component="section" spacing={rail ? { xs: 1.5, md: 3 } : 3}
      data-screen={rail ? undefined : "recommendations"}>
      {(!rail || !showResults) && <Typography variant={rail ? "h2" : "h1"}>Рекомендации</Typography>}
      {failed ? <PageError onRetry={reload} />
        : !ready ? <Skeleton variant="rounded" height={180} aria-label="Загрузка рекомендаций" />
        : showResults ? <RecommendationResults
          key={JSON.stringify([showResults.email, showResults.genres, showResults.ratings])} rail={rail} /> : (
          <Stack spacing={1} alignItems="start">
            <Typography variant="body2" color="text.secondary">Войдите, чтобы получить персональные рекомендации.</Typography>
            <Button component={NextLink} href={rail ? "/catalog" : "/login"} variant={rail ? "outlined" : "text"}
              color="secondary" sx={{ minHeight: 36, px: 1 }}>{rail ? "В каталог" : "Войти"}</Button>
          </Stack>
        )}
    </Stack>
  )
}

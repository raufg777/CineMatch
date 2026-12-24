"use client"

import { Box, Button } from "@mui/material"
import { useCallback, useEffect, useRef, useState } from "react"
import { backendRequest } from "@/shared/api/backend"
import type { Movie } from "@/entities/movie/model"
import { PageError } from "@/shared/ui/page-status"

type MovieItems = { items: Movie[]; total: number }

type PageState<Page extends MovieItems> = {
  path: string
  initial: Page
  page: Page
  offset: number
  pending: boolean
  error?: boolean
}

export function useMoviePages<Page extends MovieItems>(
  path: string,
  initial: Page | null | undefined,
  fetchPage: (path: string, init?: RequestInit) => Promise<Page> = backendRequest<Page>,
) {
  const [state, setState] = useState<PageState<Page>>()
  const request = useRef<AbortController | null>(null)
  const current = state?.path === path && state.initial === initial ? state : undefined
  const page = current?.page ?? initial
  const offset = current?.offset ?? initial?.items.length ?? 0
  const hasMore = Boolean(page && offset < page.total)

  useEffect(() => () => {
    request.current?.abort()
    request.current = null
  }, [path, initial])

  const loadMore = useCallback(async () => {
    if (!initial || !page || !hasMore || request.current) return
    const controller = new AbortController()
    request.current = controller
    const active: PageState<Page> = { path, initial, page, offset, pending: true }
    setState(active)
    try {
      const next = await fetchPage(`${path}&offset=${offset}`, { signal: controller.signal })
      if (controller.signal.aborted) return
      const items = [...new Map([...page.items, ...next.items].map(movie => [movie.id, movie])).values()]
      setState({ ...active, page: { ...next, items }, pending: false,
        offset: next.items.length ? offset + next.items.length : next.total })
    } catch {
      if (!controller.signal.aborted) setState({ ...active, pending: false, error: true })
    } finally {
      if (request.current === controller) request.current = null
    }
  }, [path, initial, page, offset, hasMore, fetchPage])

  return { page, hasMore, pending: current?.pending ?? false, error: current?.error ?? false, loadMore }
}

export function MoviePageLoader({ pending, error, loadMore }: {
  pending: boolean
  error: boolean
  loadMore: () => void
}) {
  const marker = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (pending || error || !marker.current || typeof IntersectionObserver === "undefined") return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) loadMore()
    }, { rootMargin: "0px 0px 600px" })
    observer.observe(marker.current)
    return () => observer.disconnect()
  }, [pending, error, loadMore])

  return (
    <Box ref={marker} sx={{ alignSelf: "start" }}>
      {error ? <PageError onRetry={loadMore} /> :
        <Button loading={pending} onClick={loadMore} color="secondary">Показать ещё</Button>}
    </Box>
  )
}

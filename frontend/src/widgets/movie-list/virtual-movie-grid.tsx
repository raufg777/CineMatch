"use client"

import { Box, useMediaQuery, useTheme } from "@mui/material"
import { useEffect, useRef, useState } from "react"
import type { Movie } from "@/entities/movie/model"
import { MovieCard, MovieGrid } from "./movie-components"

const overscan = 3

export function VirtualMovieGrid({ movies, showFeatured }: {
  movies: readonly Movie[]
  showFeatured?: boolean
}) {
  const theme = useTheme()
  const desktop = useMediaQuery(theme.breakpoints.up("md"))
  const tablet = useMediaQuery(theme.breakpoints.up("sm"))
  const columns = desktop ? 4 : tablet ? 2 : 1
  const rowHeight = desktop ? 502 : 192
  const gap = Number.parseFloat(theme.spacing(desktop ? 3 : 1.5))
  const stride = rowHeight + gap
  const rowCount = Math.ceil(movies.length / columns)
  const height = Math.max(0, rowCount * stride - gap)
  const container = useRef<HTMLDivElement>(null)
  const [range, setRange] = useState<{ first: number; last: number }>()
  const [focusedMovie, setFocusedMovie] = useState<string>()

  useEffect(() => {
    const element = container.current
    if (!element) return
    let frame = 0
    function measure() {
      frame = 0
      if (!element) return
      const top = element.getBoundingClientRect().top
      const first = Math.min(rowCount, Math.max(0, Math.floor(-top / stride) - overscan))
      const last = Math.max(first, Math.min(rowCount, Math.ceil((window.innerHeight - top) / stride) + overscan))
      setRange(previous => previous?.first === first && previous.last === last ? previous : { first, last })
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(measure)
    }
    const observer = new ResizeObserver(schedule)
    observer.observe(element)
    observer.observe(document.body)
    window.addEventListener("scroll", schedule, { passive: true })
    window.addEventListener("resize", schedule)
    measure()
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener("scroll", schedule)
      window.removeEventListener("resize", schedule)
    }
  }, [rowCount, stride])

  const rows = new Set<number>()
  if (range) {
    for (let row = range.first; row < Math.min(rowCount, range.last); row++) rows.add(row)
    const focusedIndex = focusedMovie ? movies.findIndex(movie => movie.id === focusedMovie) : -1
    if (focusedIndex >= 0) rows.add(Math.floor(focusedIndex / columns))
  }

  return (
    <Box ref={container} role={range ? "list" : undefined} data-virtual-movie-grid=""
      sx={{ position: "relative", height: range ? height : undefined }}>
      {!range ? <MovieGrid movies={movies.slice(0, 12)} showFeatured={showFeatured} /> :
        [...rows].sort((a, b) => a - b).map(row => (
          <Box key={row} role="presentation" data-virtual-row={row}
            style={{ top: row * stride, height: rowHeight, gap }}
            sx={{ position: "absolute", insetInline: 0, display: "grid",
              gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
            {movies.slice(row * columns, (row + 1) * columns).map((movie, index) => (
              <Box key={movie.id} role="listitem" aria-posinset={row * columns + index + 1}
                aria-setsize={movies.length} sx={{ minWidth: 0 }}
                onFocusCapture={() => setFocusedMovie(movie.id)}
                onBlurCapture={event => {
                  if (!event.currentTarget.contains(event.relatedTarget)) setFocusedMovie(undefined)
                }}>
                <MovieCard movie={movie} compact showFeatured={showFeatured} virtualized />
              </Box>
            ))}
          </Box>
        ))}
    </Box>
  )
}

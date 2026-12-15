"use client"

import Favorite from "@mui/icons-material/Favorite"
import FavoriteBorder from "@mui/icons-material/FavoriteBorder"
import { Button, IconButton } from "@mui/material"
import { useState } from "react"
import type { Movie } from "@/entities/movie/model"
import { GuestAccessPrompt } from "@/features/demo-session/guest-access-prompt"
import { useDemoSession } from "@/features/demo-session/session"

export function FavoriteButton({ movie, detailed = false }: { movie: Movie; detailed?: boolean }) {
  const { account, removed, toggleSavedFilm } = useDemoSession()
  const [prompt, setPrompt] = useState(false)
  const selected = account?.favorites.includes(movie.id) ?? false
  const label = selected ? "Убрать из избранного"
    : removed.favorites.includes(movie.id) ? "Вернуть в избранное" : "В избранное"
  const icon = selected ? <Favorite /> : <FavoriteBorder />

  function toggle() {
    if (!account) {
      setPrompt(true)
      return
    }
    toggleSavedFilm("favorites", movie.id)
  }

  return (
    <>
      {detailed
        ? <Button variant="outlined" color="secondary" startIcon={icon} onClick={toggle} aria-pressed={selected}>{label}</Button>
        : <IconButton color="primary" title={label} aria-label={label} aria-pressed={selected} onClick={toggle}>{icon}</IconButton>}
      {prompt && <GuestAccessPrompt movie={movie} onClose={() => setPrompt(false)} />}
    </>
  )
}

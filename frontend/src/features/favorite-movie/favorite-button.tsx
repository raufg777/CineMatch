"use client"

import Favorite from "@mui/icons-material/Favorite"
import FavoriteBorder from "@mui/icons-material/FavoriteBorder"
import { Alert, Button, IconButton, Snackbar } from "@mui/material"
import { useState } from "react"
import type { Movie } from "@/entities/movie/model"
import { GuestAccessPrompt } from "@/features/demo-session/guest-access-prompt"
import { useSession } from "@/features/demo-session/session"
import { apiStatus } from "@/shared/api/backend"

export function FavoriteButton({ movie, detailed = false }: { movie: Movie; detailed?: boolean }) {
  const { account, ready, failed, removed, toggleSavedFilm } = useSession()
  const [prompt, setPrompt] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)
  const selected = account?.favorites.includes(movie.id) ?? false
  const label = selected ? "Убрать из избранного"
    : removed.favorites.includes(movie.id) ? "Вернуть в избранное" : "В избранное"
  const icon = selected ? <Favorite /> : <FavoriteBorder />

  async function toggle() {
    if (!account) {
      setPrompt(true)
      return
    }
    setPending(true)
    setError(false)
    try {
      await toggleSavedFilm("favorites", movie.id)
    } catch (cause) {
      if (apiStatus(cause) === 401) setPrompt(true)
      else setError(true)
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      {detailed
        ? <Button variant="outlined" color="secondary" startIcon={icon} onClick={toggle} aria-pressed={selected} disabled={!ready || failed} loading={pending}>{label}</Button>
        : <IconButton color="primary" title={label} aria-label={label} aria-pressed={selected} onClick={toggle} disabled={!ready || failed || pending}>{icon}</IconButton>}
      <Snackbar open={error} onClose={() => setError(false)}>
        <Alert severity="error" onClose={() => setError(false)} action={<Button onClick={toggle}>Повторить</Button>}>
          Не удалось изменить избранное.
        </Alert>
      </Snackbar>
      {prompt && <GuestAccessPrompt movie={movie} onClose={() => setPrompt(false)} />}
    </>
  )
}

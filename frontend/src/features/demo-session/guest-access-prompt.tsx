"use client"

import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from "@mui/material"
import { RouterLink as NextLink } from "@/shared/ui/router-link"
import { useId } from "react"
import { moviePath, type Movie } from "@/entities/movie/model"

export function GuestAccessPrompt({ movie, onClose }: { movie: Movie; onClose: () => void }) {
  const next = encodeURIComponent(moviePath(movie.id))
  const titleId = useId()
  return (
    <Dialog open onClose={onClose} aria-labelledby={titleId}>
      <DialogTitle id={titleId}>Войдите в CineMatch</DialogTitle>
      <DialogContent>Войдите или зарегистрируйтесь, чтобы выполнить действие с фильмом.</DialogContent>
      <DialogActions sx={{ px: 3, pb: 2, flexWrap: "wrap", gap: 1 }}>
        <Button onClick={onClose}>Отмена</Button>
        <Button component={NextLink} href={`/register?next=${next}`} color="secondary">Регистрация</Button>
        <Button component={NextLink} href={`/login?next=${next}`} variant="contained">Войти</Button>
      </DialogActions>
    </Dialog>
  )
}

"use client"

import { Alert, Button, Paper, Rating, Stack, Typography } from "@mui/material"
import { useId, useState } from "react"
import type { Movie } from "@/entities/movie/model"
import { GuestAccessPrompt } from "@/features/demo-session/guest-access-prompt"
import { useSession } from "@/features/demo-session/session"
import { apiStatus } from "@/shared/api/backend"

export function UserRating({ movie, onAverage }: { movie: Movie; onAverage?: (value: number) => void }) {
  const { account, ready, failed, reload, rate } = useSession()
  const [draft, setDraft] = useState<number | null>(null)
  const [saved, setSaved] = useState(false)
  const [prompt, setPrompt] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)
  const id = useId()
  const current = account?.ratings[movie.id] ?? null
  const value = draft ?? current

  return (
    <Stack component={Paper} elevation={0} spacing={1} role="group" aria-label="Ваша оценка" sx={{ p: 2, minHeight: 134 }}>
      <Typography sx={{ fontSize: 20, fontWeight: 700 }}>Ваша оценка</Typography>
      <Stack direction="row" spacing={1} alignItems="center">
        <Rating name={id} max={10} value={value} size="small" disabled={!ready || failed || pending}
          getLabelText={stars => `${stars} из 10`}
          sx={{ fontSize: { xs: "clamp(16px, 6.15vw, 24px)", md: 20 },
            "& .MuiRating-iconEmpty": { color: "text.secondary" },
            "& .MuiRating-label": { pr: { xs: "2px", md: 0 } } }}
        onChange={(_, nextValue) => {
          if (!account) { setPrompt(true); return }
          setDraft(nextValue)
          setSaved(false)
          setError(false)
        }} />
        <Typography variant="body2" sx={{ whiteSpace: "nowrap", fontWeight: 700 }}>{value ?? 0}/10</Typography>
      </Stack>
      <Button variant="contained" aria-label={error ? "Повторить сохранение оценки" : "Сохранить оценку"} sx={{ alignSelf: "end", minHeight: 36 }}
        loading={pending} disabled={!ready || failed || (!!account && (draft === null || draft === current))}
        onClick={async () => {
        if (!account) { setPrompt(true); return }
        if (draft === null || !Number.isInteger(draft) || draft < 1 || draft > 10) return
        setPending(true)
        setError(false)
        try {
          const result = await rate(movie.id, draft)
          onAverage?.(result.averageRating)
          setDraft(null)
          setSaved(true)
        } catch (cause) {
          if (apiStatus(cause) === 401) setPrompt(true)
          else setError(true)
        } finally {
          setPending(false)
        }
      }}>{error ? "Повторить" : "Сохранить"}</Button>
      {failed && <Alert severity="error" action={<Button onClick={reload}>Повторить</Button>}>Не удалось проверить вход.</Alert>}
      {error && <Alert severity="error">Не удалось сохранить оценку.</Alert>}
      {saved && <Alert severity="success">Оценка сохранена</Alert>}
      {prompt && <GuestAccessPrompt movie={movie} onClose={() => setPrompt(false)} />}
    </Stack>
  )
}

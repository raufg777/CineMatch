"use client"

import { Alert, Box, Button, Card, Skeleton, Stack, Typography } from "@mui/material"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { SignInLink } from "@/features/demo-session/auth"
import { GenrePicker } from "@/features/genre-preferences/genre-picker"
import { useSession } from "@/features/demo-session/session"
import { PageError } from "@/shared/ui/page-status"

export function Onboarding({ next, genres }: { next?: string; genres: string[] }) {
  const { account, ready, failed, reload, saveGenres } = useSession()
  const [selected, setSelected] = useState<string[]>([])
  const [selectionError, setSelectionError] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const [pending, setPending] = useState(false)
  const router = useRouter()
  if (!ready) return <Skeleton variant="rounded" height={220} aria-label="Загрузка" />
  if (failed) return <PageError onRetry={reload} />
  if (!account) return <Stack spacing={2}><Typography variant="h1">Любимые жанры</Typography><SignInLink /></Stack>

  async function complete(selection: string[]) {
    setPending(true)
    setSaveError(false)
    try {
      if (selection.length) await saveGenres(selection)
      router.push(next ?? "/recommendations")
    } catch {
      setSaveError(true)
    } finally {
      setPending(false)
    }
  }

  return (
    <Box component="section" aria-labelledby="genre-spread-title" data-screen="genres"
      sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "minmax(0, 480px) minmax(0, 648px)" },
      gap: { xs: 2, md: 4 }, pt: { md: 4 } }}>
      <Stack justifyContent="space-between" sx={{ minHeight: { xs: 176, md: 548 }, overflow: "hidden", borderRadius: 1 }}>
        <Box aria-hidden="true" sx={{
          height: { xs: 50, md: 368 },
          background: {
            xs: "url('/illustrations/genres-mobile.webp') center / cover no-repeat",
            md: "url('/illustrations/genres-desktop.webp') center / cover no-repeat",
          },
        }} />
        <Stack spacing={1} justifyContent="center" sx={{ px: { xs: 2, md: 4 }, minHeight: { xs: 126, md: 180 } }}>
          <Typography id="genre-spread-title" variant="h1">Любимые жанры</Typography>
          <Typography color="text.secondary" sx={{ maxWidth: 404 }}>Выберите один или несколько жанров для первой подборки.</Typography>
        </Stack>
      </Stack>
      <Card role="group" aria-label="Выбор любимых жанров" elevation={0}
        sx={{ p: { xs: 2, md: 4 }, minHeight: { md: 548 }, display: "grid", alignContent: "center" }}>
        <Stack spacing={{ xs: 1.5, md: 7.5 }}>
          <GenrePicker genres={genres} selected={selected} onChange={value => { setSelected(value); setSelectionError(false) }} />
          {selectionError && <Alert severity="error">Выберите хотя бы один жанр или пропустите этот шаг.</Alert>}
          {saveError && <Alert severity="error">Не удалось сохранить жанры. Попробуйте ещё раз.</Alert>}
          <Stack direction="row" justifyContent="space-between" gap={1}>
            <Button disabled={pending} color="secondary" onClick={() => complete([])} sx={{ px: 1 }}>Пропустить</Button>
            <Button loading={pending} variant="contained" onClick={() => {
              if (!selected.length) { setSelectionError(true); return }
              complete(selected)
            }} sx={{ minHeight: 40 }}>Продолжить</Button>
          </Stack>
        </Stack>
      </Card>
    </Box>
  )
}

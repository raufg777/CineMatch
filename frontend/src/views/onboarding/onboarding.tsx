"use client"

import { Alert, Box, Button, Card, Skeleton, Stack, Typography } from "@mui/material"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { SignInLink } from "@/features/demo-session/auth"
import { GenrePicker } from "@/features/genre-preferences/genre-picker"
import { useDemoSession } from "@/features/demo-session/session"

export function Onboarding({ next }: { next?: string }) {
  const { account, ready, update } = useDemoSession()
  const [selected, setSelected] = useState<string[]>([])
  const [selectionError, setSelectionError] = useState(false)
  const router = useRouter()
  if (!ready) return <Skeleton variant="rounded" height={220} aria-label="Загрузка" />
  if (!account) return <Stack spacing={2}><Typography variant="h1">Любимые жанры</Typography><SignInLink /></Stack>

  function complete(selection: string[]) {
    if (!account) return
    update({ ...account, genres: selection })
    router.push(next ?? "/recommendations")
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
          <GenrePicker selected={selected} onChange={value => { setSelected(value); setSelectionError(false) }} />
          {selectionError && <Alert severity="error">Выберите хотя бы один жанр или пропустите этот шаг.</Alert>}
          <Stack direction="row" justifyContent="space-between" gap={1}>
            <Button color="secondary" onClick={() => complete([])} sx={{ px: 1 }}>Пропустить</Button>
            <Button variant="contained" onClick={() => {
              if (!selected.length) { setSelectionError(true); return }
              complete(selected)
            }} sx={{ minHeight: 40 }}>Продолжить</Button>
          </Stack>
        </Stack>
      </Card>
    </Box>
  )
}

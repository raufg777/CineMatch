"use client"

import { Alert, Button, Link, Skeleton, Stack, Typography } from "@mui/material"
import { RouterLink as NextLink } from "@/shared/ui/router-link"

export function PageLoading() {
  return (
    <Stack role="status" aria-label="Загрузка" spacing={2}>
      <Skeleton variant="text" width="40%" height={40} />
      <Skeleton variant="rounded" height={220} />
    </Stack>
  )
}

export function PageError({ onRetry }: { onRetry: () => void }) {
  return (
    <Stack spacing={2} alignItems="start">
      <Alert severity="error">Не удалось загрузить страницу. Попробуйте ещё раз.</Alert>
      <Button variant="contained" onClick={onRetry}>Повторить</Button>
    </Stack>
  )
}

export function PageNotFound() {
  return (
    <Stack spacing={2}>
      <Typography variant="h1">Страница не найдена</Typography>
      <Link component={NextLink} href="/catalog" sx={{ alignSelf: "start" }}>К каталогу</Link>
    </Stack>
  )
}

"use client"

import { Alert, Box, Button, Card, Stack, TextField, Typography } from "@mui/material"
import NextLink from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { demoAccount, demoEmail, demoPassword, newAccount, useDemoSession } from "./session"

function withReturn(path: string, next?: string) {
  return next ? path + "?next=" + encodeURIComponent(next) : path
}

export function AuthForm({ register = false, next }: { register?: boolean; next?: string }) {
  const router = useRouter()
  const { update } = useDemoSession()
  const [error, setError] = useState(false)

  return (
    <Box data-screen="auth" sx={{ display: "grid", placeItems: "center", minHeight: { md: 676 } }}>
      <Card elevation={0} sx={{ width: "100%", maxWidth: 440, p: { xs: 2, md: 4 }, position: "relative", top: { md: 2 } }}>
        <Stack component="form" spacing={{ xs: 1.5, md: 3 }} onSubmit={event => {
          event.preventDefault()
          const values = new FormData(event.currentTarget)
          const email = String(values.get("email")).trim().toLowerCase()
          if (register) {
            const name = String(values.get("name")).trim()
            if (!name) { setError(true); return }
            update(newAccount(name, email))
            router.push(withReturn("/onboarding/genres", next))
            return
          }
          if (email !== demoEmail || values.get("password") !== demoPassword) { setError(true); return }
          update(demoAccount)
          router.push(next ?? "/account")
        }}>
          <Typography variant="h1">{register ? "Регистрация" : "Вход"}</Typography>
          <Stack spacing={{ xs: 1.5, md: 2 }}>
            {register && <TextField name="name" label="Имя пользователя" required
              slotProps={{ inputLabel: { required: false } }} autoComplete="nickname" />}
            <TextField name="email" label="Электронная почта" type="email" required
              slotProps={{ inputLabel: { required: false } }} autoComplete="email" />
            <TextField name="password" label="Пароль" type="password" required
              slotProps={{ inputLabel: { required: false } }} autoComplete={register ? "new-password" : "current-password"} />
          </Stack>
          {error && <Alert severity="error">
            {register ? "Укажите имя пользователя." : "Не удалось войти. Тестовые данные: " + demoEmail + " / " + demoPassword}
          </Alert>}
          <Button type="submit" variant="contained">{register ? "Создать аккаунт" : "Войти"}</Button>
          <Stack direction={{ xs: "column", md: "row" }} spacing={{ xs: 0.5, md: 0.5 }}
            sx={{ alignItems: { xs: "start", md: "center" }, justifyContent: "center" }}>
            <Typography variant="body2" color="text.secondary">{register ? "Уже есть аккаунт?" : "Нет аккаунта?"}</Typography>
            <Button component={NextLink} href={withReturn(register ? "/login" : "/register", next)} color="secondary" sx={{ px: 1 }}>
              {register ? "Войти" : "Зарегистрироваться"}
            </Button>
          </Stack>
        </Stack>
      </Card>
    </Box>
  )
}

export function SignInLink() {
  return <Button component={NextLink} href="/login" variant="contained" sx={{ alignSelf: "start" }}>Войти</Button>
}

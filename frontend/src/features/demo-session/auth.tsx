"use client"

import { Alert, Box, Button, Card, Stack, TextField, Typography } from "@mui/material"
import { RouterLink as NextLink } from "@/shared/ui/router-link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { apiStatus } from "@/shared/api/backend"
import { useSession } from "./session"

function withReturn(path: string, next?: string) {
  return next ? path + "?next=" + encodeURIComponent(next) : path
}

export function AuthForm({ register = false, next }: { register?: boolean; next?: string }) {
  const router = useRouter()
  const { signIn } = useSession()
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)

  return (
    <Box data-screen="auth" sx={{ display: "grid", placeItems: "center", minHeight: { md: 676 } }}>
      <Card elevation={0} sx={{ width: "100%", maxWidth: 440, p: { xs: 2, md: 4 }, position: "relative", top: { md: 2 } }}>
        <Stack component="form" spacing={{ xs: 1.5, md: 3 }} onSubmit={async event => {
          event.preventDefault()
          const values = new FormData(event.currentTarget)
          setPending(true)
          setError("")
          try {
            await signIn(String(values.get("email")), String(values.get("password")),
              register ? String(values.get("name")) : undefined)
            router.push(register ? withReturn("/onboarding/genres", next) : next ?? "/account")
          } catch (cause) {
            const status = apiStatus(cause)
            setError(status === 401 ? "Неверная электронная почта или пароль."
              : status === 409 ? "Этот адрес уже зарегистрирован."
              : status === 422 ? "Проверьте введённые данные."
              : "Сервис временно недоступен. Попробуйте ещё раз.")
          } finally {
            setPending(false)
          }
        }}>
          <Typography variant="h1">{register ? "Регистрация" : "Вход"}</Typography>
          <Stack spacing={{ xs: 1.5, md: 2 }}>
            {register && <TextField name="name" label="Имя пользователя" required
              slotProps={{ inputLabel: { required: false } }} autoComplete="nickname" />}
            <TextField name="email" label="Электронная почта" type="email" required
              slotProps={{ inputLabel: { required: false } }} autoComplete="email" />
            <TextField name="password" label="Пароль" type="password" required
              slotProps={{ inputLabel: { required: false }, htmlInput: { minLength: register ? 8 : undefined, maxLength: 1024 } }}
              autoComplete={register ? "new-password" : "current-password"} />
          </Stack>
          {error && <Alert severity="error">{error}</Alert>}
          <Button type="submit" variant="contained" loading={pending}>{register ? "Создать аккаунт" : "Войти"}</Button>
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

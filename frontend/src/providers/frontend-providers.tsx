"use client"

import { CssBaseline, ThemeProvider } from "@mui/material"
import type { ReactNode } from "react"
import { SessionProvider } from "@/features/demo-session/session"
import { theme } from "@/shared/theme/cinematch"

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <SessionProvider>{children}</SessionProvider>
    </ThemeProvider>
  )
}

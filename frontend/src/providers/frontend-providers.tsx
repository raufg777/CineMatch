"use client"

import { CssBaseline, ThemeProvider } from "@mui/material"
import type { ReactNode } from "react"
import { DemoSession } from "@/features/demo-session/session"
import { theme } from "@/shared/theme/cinematch"

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <DemoSession>{children}</DemoSession>
    </ThemeProvider>
  )
}

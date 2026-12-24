"use client"

import { CssBaseline, ThemeProvider } from "@mui/material"
import type { ReactNode } from "react"
import { SessionProvider } from "@/features/demo-session/session"
import { theme } from "@/shared/theme/cinematch"
import { NavigationProgress } from "@/shared/ui/navigation-progress"

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <NavigationProgress />
      <SessionProvider>{children}</SessionProvider>
    </ThemeProvider>
  )
}

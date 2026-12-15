import { Box } from "@mui/material"
import type { ReactNode } from "react"
import { Footer, TopNavigation } from "@/widgets/top-navigation/top-navigation"

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <Box sx={{
      width: { xs: "calc(100% - 32px)", md: "calc(100% - 64px)" }, maxWidth: 1160,
      mx: "auto", pt: { xs: 2, md: 3 }, pb: 3, minHeight: { xs: "100dvh", md: "max(900px, 100dvh)" },
      display: "flex", flexDirection: "column", gap: { xs: 3, md: 3 },
      "&:has([data-screen='recommendations'])": { minHeight: { md: 1040 } },
      "&:has([data-screen='account'])": { mb: { md: 7.5 } },
      "&:has([data-screen='home'], [data-screen='catalog'])": { pb: { xs: 3, md: 6 } },
    }}>
      <TopNavigation />
      <Box component="main" sx={{
        minWidth: 0, flexGrow: { md: 1 },
        "&:has([data-screen='home'], [data-screen='catalog'])": { pt: { md: 1 }, flexGrow: 0 },
        "&:has([data-screen='film'])": { pb: { md: 1 } },
      }}>
        {children}
      </Box>
      <Footer />
    </Box>
  )
}

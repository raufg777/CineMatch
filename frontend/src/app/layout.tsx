import type { Metadata } from "next"
import { AppRouterCacheProvider } from "@mui/material-nextjs/v16-appRouter"
import type { ReactNode } from "react"
import "@fontsource/roboto/cyrillic-400.css"
import "@fontsource/roboto/cyrillic-500.css"
import "@fontsource/roboto/cyrillic-700.css"
import "@fontsource/roboto/latin-400.css"
import "@fontsource/roboto/latin-500.css"
import "@fontsource/roboto/latin-700.css"
import { Providers } from "@/providers/frontend-providers"
import { AppShell } from "@/widgets/app-shell/app-shell"

export const metadata: Metadata = {
  title: { default: "CineMatch", template: "%s · CineMatch" },
  description: "Каталог фильмов и персональные рекомендации CineMatch.",
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru">
      <body>
        <AppRouterCacheProvider>
          <Providers>
            <AppShell>{children}</AppShell>
          </Providers>
        </AppRouterCacheProvider>
      </body>
    </html>
  )
}

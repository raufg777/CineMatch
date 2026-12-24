"use client"

import { Box, Button, Paper, Stack } from "@mui/material"
import { usePathname } from "next/navigation"
import { RouterLink as NextLink } from "@/shared/ui/router-link"
import { useSession } from "@/features/demo-session/session"

const links = [
  { href: "/", label: "Главная" },
  { href: "/catalog", label: "Каталог" },
  { href: "/recommendations", label: "Рекомендации" },
]

const activeStyle = { color: "text.primary", bgcolor: "#39334D", boxShadow: "inset 0 -2px #FFC46A" }

export function TopNavigation() {
  const pathname = usePathname()
  const { account } = useSession()
  const accountPath = account ? "/account" : "/login"
  const accountActive = pathname === "/account"

  return (
    <Paper component="header" elevation={0} sx={{ height: { xs: 104, md: 64 }, px: { xs: 1, md: 2 }, py: { xs: 1, md: 0 } }}>
      <Box component="nav" aria-label="Основная навигация" sx={{
        height: "100%", display: "grid", alignItems: "center",
        gridTemplateColumns: { xs: "1fr auto", md: "1fr auto 1fr" }, rowGap: 0.5,
      }}>
        <Box component={NextLink} href="/" sx={{ width: "fit-content", display: "block", gridColumn: 1, gridRow: 1 }}>
          <Box component="img" src="/brand/cinematch.svg" alt="CineMatch" width={154} height={32}
            sx={{ display: "block", width: { xs: 133, md: 154 }, height: "auto" }} />
        </Box>
        <Stack direction="row" spacing={0.5}
          sx={{ gridColumn: { xs: "1 / -1", md: 2 }, gridRow: { xs: 2, md: 1 }, minWidth: 0 }}>
          {links.map(({ href, label }) => {
            const active = pathname === href || (href === "/catalog" && pathname.startsWith("/movies/"))
            return (
              <Button key={href} component={NextLink} href={href} aria-current={active ? "page" : undefined}
                sx={{ minWidth: 0, px: { xs: 1, md: 1.5 }, color: "text.secondary",
                  "&:hover": { bgcolor: "action.hover" }, ...(active && activeStyle) }}>
                {label}
              </Button>
            )
          })}
        </Stack>
        <Button component={NextLink} href={accountPath} aria-current={accountActive ? "page" : undefined}
          color="secondary" sx={{ gridColumn: { xs: 2, md: 3 }, gridRow: 1, justifySelf: "end", whiteSpace: "nowrap", px: 1,
            ...(accountActive && { ...activeStyle, boxShadow: { xs: "none", md: activeStyle.boxShadow } }) }}>
          {account ? "Личный кабинет" : "Войти"}
        </Button>
      </Box>
    </Paper>
  )
}

export function Footer() {
  return (
    <Stack component="footer" direction="row" alignItems="center" justifyContent="space-between"
      sx={{ height: { xs: 33, md: 64 }, borderTop: 1, borderColor: "divider", pt: { xs: 1.5, md: 0 } }}>
      <Box component={NextLink} href="/" sx={{ color: { xs: "text.secondary", md: "text.primary" }, textDecoration: "none",
        fontSize: { xs: 14, md: 17 }, fontWeight: { xs: 400, md: 700 } }}>CineMatch</Box>
      <Stack component="nav" aria-label="Навигация в подвале" direction="row" spacing={1} sx={{ display: { xs: "none", md: "flex" } }}>
        {links.map(({ href, label }) => <Button key={href} component={NextLink} href={href} sx={{ color: "text.secondary", px: 1 }}>{label}</Button>)}
      </Stack>
    </Stack>
  )
}

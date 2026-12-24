"use client"

import { LinearProgress } from "@mui/material"

export function NavigationPending() {
  return <span hidden aria-hidden="true" data-navigation-pending="" />
}

export function NavigationProgress() {
  return <LinearProgress color="secondary" aria-label="Переход на другую страницу" sx={{
    display: "none", position: "fixed", inset: "0 0 auto", height: 3,
    zIndex: theme => theme.zIndex.snackbar + 1, pointerEvents: "none",
    "@keyframes showNavigationProgress": { from: { opacity: 0 }, to: { opacity: 1 } },
    "body:has([data-navigation-pending]) &": {
      display: "block", opacity: 0, animation: "showNavigationProgress 120ms 100ms forwards",
    },
    "@media (prefers-reduced-motion: reduce)": {
      "body:has([data-navigation-pending]) &": { opacity: 1, animation: "none", bgcolor: "secondary.main" },
      "& .MuiLinearProgress-bar": { animation: "none" },
    },
  }} />
}

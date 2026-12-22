"use client"

import NextLink, { useLinkStatus } from "next/link"
import { forwardRef, type ComponentPropsWithoutRef } from "react"
import { NavigationPending } from "./navigation-progress"

function LinkProgress() {
  const { pending } = useLinkStatus()
  return pending ? <NavigationPending /> : null
}

export const RouterLink = forwardRef<HTMLAnchorElement, ComponentPropsWithoutRef<typeof NextLink>>(
  function RouterLink({ children, ...props }, ref) {
    return <NextLink {...props} ref={ref}>{children}<LinkProgress /></NextLink>
  },
)

"use client"

import { PageError } from "@/shared/ui/page-status"

export default function RouteError({ retry }: { retry: () => void }) {
  return <PageError onRetry={retry} />
}

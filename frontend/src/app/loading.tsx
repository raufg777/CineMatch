import { NavigationPending } from "@/shared/ui/navigation-progress"
import { PageLoading } from "@/shared/ui/page-status"

export default function Loading() {
  return <><NavigationPending /><PageLoading /></>
}

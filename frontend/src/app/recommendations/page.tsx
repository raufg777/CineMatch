import { Recommendations } from "@/widgets/recommendations/recommendations"
import { publicBackend } from "@/shared/api/backend-server"
import type { MoviePage } from "@/shared/api/backend"

export const metadata = { title: "Рекомендации" }

export default async function RecommendationsPage() {
  const { items } = await publicBackend<MoviePage>("/movies?sort=popularity")
  return <Recommendations movies={items} />
}

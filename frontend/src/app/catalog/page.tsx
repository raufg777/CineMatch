import { Catalog } from "@/views/catalog/catalog"
import { publicBackend } from "@/shared/api/backend-server"
import type { MoviePage } from "@/shared/api/backend"

export const metadata = { title: "Каталог" }

export default async function CatalogPage({ searchParams }: PageProps<"/catalog">) {
  const { q, filters } = await searchParams
  const query = typeof q === "string" ? q : ""
  const showFilters = filters === "1"
  const params = new URLSearchParams({ q: query.trim(), sort: "rating" })
  const [initial, genres] = await Promise.all([
    publicBackend<MoviePage>(`/movies?${params}`), publicBackend<string[]>("/genres"),
  ])
  return <Catalog key={`${query}:${showFilters}`} query={query} showFilters={showFilters} initial={initial} genres={genres} />
}

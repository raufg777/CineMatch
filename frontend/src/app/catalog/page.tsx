import { Catalog } from "@/views/catalog/catalog"

export const metadata = { title: "Каталог" }

export default async function CatalogPage({ searchParams }: PageProps<"/catalog">) {
  const { q, filters } = await searchParams
  const query = typeof q === "string" ? q : ""
  const showFilters = filters === "1"
  return <Catalog key={`${query}:${showFilters}`} query={query} showFilters={showFilters} />
}

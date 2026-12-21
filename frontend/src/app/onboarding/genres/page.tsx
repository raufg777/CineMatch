import { Onboarding } from "@/views/onboarding/onboarding"
import { filmReturnPath } from "@/entities/movie/model"
import { publicBackend } from "@/shared/api/backend-server"

export const metadata = { title: "Любимые жанры" }

export default async function GenresPage({ searchParams }: PageProps<"/onboarding/genres">) {
  const { next } = await searchParams
  const genres = await publicBackend<string[]>("/genres")
  return <Onboarding genres={genres} next={filmReturnPath(typeof next === "string" ? next : undefined)} />
}

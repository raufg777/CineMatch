import { Onboarding } from "@/views/onboarding/onboarding"
import { filmReturnPath } from "@/entities/movie/model"

export const metadata = { title: "Любимые жанры" }

export default async function GenresPage({ searchParams }: PageProps<"/onboarding/genres">) {
  const { next } = await searchParams
  return <Onboarding next={filmReturnPath(typeof next === "string" ? next : undefined)} />
}

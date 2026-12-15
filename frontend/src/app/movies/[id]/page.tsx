import { notFound } from "next/navigation"
import { movies } from "@/entities/movie/model"
import { MovieDetail } from "@/views/movie/movie-detail"

export const dynamicParams = false

export function generateStaticParams() {
  return movies.map(movie => ({ id: movie.id }))
}

export async function generateMetadata({ params }: PageProps<"/movies/[id]">) {
  const { id } = await params
  return { title: movies.find(movie => movie.id === id)?.title ?? "Фильм" }
}

export default async function MoviePage({ params }: PageProps<"/movies/[id]">) {
  const { id } = await params
  const movie = movies.find(entry => entry.id === id)
  if (!movie) notFound()
  return <MovieDetail key={movie.id} movie={movie} />
}

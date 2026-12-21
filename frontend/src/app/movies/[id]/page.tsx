import { notFound } from "next/navigation"
import { cache } from "react"
import type { Movie } from "@/entities/movie/model"
import { apiStatus, movieApiPath, type MoviePage } from "@/shared/api/backend"
import { publicBackend } from "@/shared/api/backend-server"
import { MovieDetail } from "@/views/movie/movie-detail"

const getMovie = cache(async (id: string) => {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) notFound()
  try {
    return await publicBackend<Movie>(movieApiPath(id))
  } catch (error) {
    if (apiStatus(error) === 404) notFound()
    throw error
  }
})

export async function generateMetadata({ params }: PageProps<"/movies/[id]">) {
  const { id } = await params
  const movie = await getMovie(id)
  return { title: movie.title }
}

export default async function MoviePage({ params }: PageProps<"/movies/[id]">) {
  const { id } = await params
  const movie = await getMovie(id)
  const genre = movie.genres[0]
  const query = new URLSearchParams({ sort: "popularity", limit: "5", ...(genre ? { genre } : {}) })
  const related = genre ? (await publicBackend<MoviePage>(`/movies?${query}`)).items
    .filter(film => film.id !== movie.id).slice(0, 4) : []
  return <MovieDetail key={movie.id} movie={movie} related={related} />
}

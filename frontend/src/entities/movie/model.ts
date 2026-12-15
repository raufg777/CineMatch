import filmFixtures from "../../../mocks/films.json"
import userFixtures from "../../../mocks/users.json"

type WatchService = { name: string; url: string }

export type Movie = {
  id: string
  title: string
  year: number
  genres: readonly string[]
  country?: string
  featuredYear?: number
  externalRating?: number
  averageRating?: number
  popularity?: number
  description: string
  poster: string
  services?: readonly WatchService[]
}

const ratingsByUser: ReadonlyArray<Partial<Record<string, number>>> = userFixtures.map(user => user.ratings)

export const movies: readonly Movie[] = filmFixtures.map(film => {
  const ratings = ratingsByUser.map(ratings => ratings[film.id]).filter(value => value !== undefined)
  const averageRating = ratings.length ? ratings.reduce((sum, value) => sum + value, 0) / ratings.length : undefined
  return { ...film, averageRating }
})

export const featuredId = movies.find(movie => movie.featuredYear !== undefined)?.id

const movieById = new Map(movies.map(movie => [movie.id, movie]))

export function filmsByIds(ids: readonly string[]) {
  return ids.flatMap(id => {
    const movie = movieById.get(id)
    return movie ? [movie] : []
  })
}

export const popularMovies = movies.filter(movie => movie.popularity !== undefined)
  .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))

export const moviePath = (id: string) => `/movies/${id}`

export function filmReturnPath(value?: string) {
  return movies.some(movie => moviePath(movie.id) === value) ? value : undefined
}

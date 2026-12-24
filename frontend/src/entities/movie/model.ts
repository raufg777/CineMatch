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
  description?: string
  poster?: string
  services?: readonly WatchService[]
}

export const moviePath = (id: string) => `/movies/${id}`

export function filmReturnPath(value?: string) {
  return value && /^\/movies\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) ? value : undefined
}

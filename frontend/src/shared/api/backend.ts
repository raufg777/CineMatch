import type { Movie } from "@/entities/movie/model"

export type MoviePage = {
  items: Movie[]
  total: number
  featured: Movie | null
  countries: { code: string; name: string }[]
}

export type RecommendationPage = {
  items: { id: number; slug: string; movie: Movie }[]
  total: number
  strategy: "content" | "hybrid" | "genres" | "popularity"
}

export type AccountData = {
  name: string
  email: string
  genres: string[]
  favorites: string[]
  watchLater: string[]
  ratings: Record<string, number>
}

export type SavedRating = { slug: string; value: number; averageRating: number }
export type SavedList = "favorites" | "watchLater"

export class ApiError extends Error {
  constructor(public status: number, public code?: string, message?: string) {
    super(message ?? "Сервис временно недоступен.")
  }
}

export function apiStatus(error: unknown) {
  return error instanceof ApiError ? error.status : undefined
}

export async function backendRequest<T>(path: string, init: RequestInit = {}, base = "/api/backend"): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${base}${path}`, { credentials: "same-origin", cache: "no-store", ...init })
  } catch (error) {
    if (init.signal?.aborted) throw error
    throw new ApiError(503)
  }
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    throw new ApiError(response.status, data?.error?.code, data?.error?.message)
  }
  if (response.status === 204) return undefined as T
  return response.json()
}

export function jsonRequest(method: "POST" | "PUT", body: unknown): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
}

export function movieApiPath(slug: string) {
  return `/movies/${encodeURIComponent(slug)}`
}

"use client"

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react"
import { apiStatus, backendRequest, jsonRequest, type AccountData, type SavedList, type SavedRating } from "@/shared/api/backend"

const emptyRemoved: Record<SavedList, readonly string[]> = { favorites: [], watchLater: [] }
type Session = {
  account: AccountData | null
  ready: boolean
  failed: boolean
  removed: typeof emptyRemoved
  reload: () => Promise<void>
  signIn: (email: string, password: string, name?: string) => Promise<void>
  logout: () => Promise<void>
  rate: (slug: string, value: number) => Promise<SavedRating>
  saveGenres: (genres: string[]) => Promise<void>
  toggleSavedFilm: (list: SavedList, slug: string) => Promise<void>
}

const Context = createContext<Session | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<AccountData | null>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [removed, setRemoved] = useState(emptyRemoved)
  const revision = useRef(0)

  const replace = useCallback((next: AccountData | null) => {
    revision.current += 1
    setAccount(next)
    setRemoved(emptyRemoved)
    setFailed(false)
    setReady(true)
  }, [])

  const reload = useCallback(async () => {
    const request = ++revision.current
    setReady(false)
    setFailed(false)
    try {
      const data = await backendRequest<AccountData>("/me")
      if (request === revision.current) replace(data)
    } catch (error) {
      if (request !== revision.current) return
      replace(null)
      setFailed(apiStatus(error) !== 401)
    }
  }, [replace])

  useEffect(() => {
    void reload()
    return () => { revision.current += 1 }
  }, [reload])

  async function signIn(email: string, password: string, name?: string) {
    const data = await backendRequest<AccountData>(name === undefined ? "/auth/login" : "/auth/register",
      jsonRequest("POST", { email, password, ...(name === undefined ? {} : { name }) }))
    replace(data)
  }

  async function logout() {
    await backendRequest<void>("/auth/logout", { method: "POST" })
    replace(null)
  }

  async function change<T>(path: string, init: RequestInit, apply: (current: AccountData, result: T) => AccountData) {
    const request = revision.current
    try {
      const result = await backendRequest<T>(path, init)
      if (request === revision.current) setAccount(current => current && apply(current, result))
      return { result, current: request === revision.current }
    } catch (error) {
      if (request === revision.current && apiStatus(error) === 401) replace(null)
      throw error
    }
  }

  async function rate(slug: string, value: number) {
    const { result } = await change<SavedRating>(`/me/ratings/${encodeURIComponent(slug)}`, jsonRequest("PUT", { value }),
      (current, response) => ({ ...current, ratings: { ...current.ratings, [slug]: response.value } }))
    return result
  }

  async function saveGenres(genres: string[]) {
    await change<{ genres: string[] }>("/me/genres", jsonRequest("PUT", { genres }),
      (current, response) => ({ ...current, genres: response.genres }))
  }

  async function toggleSavedFilm(list: SavedList, slug: string) {
    const collection = list === "favorites" ? "favorites" : "watch-later"
    const method = account?.[list].includes(slug) ? "DELETE" : "PUT"
    const { result, current } = await change<{ saved: boolean }>(
      `/me/${collection}/${encodeURIComponent(slug)}`, { method },
      (previous, response) => {
        const rest = previous[list].filter(id => id !== slug)
        return { ...previous, [list]: response.saved ? [...rest, slug] : rest }
      },
    )
    if (current) setRemoved(previous => {
      const rest = previous[list].filter(id => id !== slug)
      return { ...previous, [list]: result.saved ? rest : [...rest, slug] }
    })
  }

  return <Context.Provider value={{ account, ready, failed, removed, reload, signIn, logout, rate, saveGenres, toggleSavedFilm }}>
    {children}
  </Context.Provider>
}

export function useSession() {
  const session = useContext(Context)
  if (!session) throw new Error("SessionProvider is required")
  return session
}

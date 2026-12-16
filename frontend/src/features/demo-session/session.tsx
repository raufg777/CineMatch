"use client"

import { createContext, useContext, useEffect, useState, type ReactNode } from "react"
import demoAuth from "../../../mocks/demo/auth.json"
import userFixtures from "../../../mocks/users.json"

export type DemoAccount = {
  name: string
  email: string
  genres: string[]
  favorites: string[]
  watchLater: string[]
  ratings: Record<string, number>
}

type SavedList = "favorites" | "watchLater"
const emptyRemoved: Record<SavedList, readonly string[]> = { favorites: [], watchLater: [] }

const demoUser = userFixtures.find(user => user.id === demoAuth.userId)
if (!demoUser) throw new Error("Demo user is missing from users.json")

export const demoEmail = demoUser.email
export const demoPassword = demoAuth.password
export const demoAccount: DemoAccount = {
  name: demoUser.name,
  email: demoUser.email,
  favorites: demoUser.favorites,
  watchLater: demoUser.watchLater,
  genres: demoUser.genres,
  ratings: demoUser.ratings,
}
const storageKey = "cinematch.demo-account"

export function newAccount(name: string, email: string): DemoAccount {
  return { name, email, genres: [], favorites: [], watchLater: [], ratings: {} }
}

const Session = createContext<{
  ready: boolean
  account: DemoAccount | null
  removed: Record<SavedList, readonly string[]>
  update: (account: DemoAccount) => void
  logout: () => void
  toggleSavedFilm: (list: SavedList, filmId: string) => void
} | null>(null)

export function DemoSession({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<DemoAccount | null>(null)
  const [ready, setReady] = useState(false)
  const [removed, setRemoved] = useState(emptyRemoved)

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(storageKey)
      if (stored) setAccount(JSON.parse(stored))
    } catch {
      // A demo session can also run with browser storage disabled.
    }
    setReady(true)
  }, [])

  function update(nextAccount: DemoAccount) {
    if (account?.email !== nextAccount.email) setRemoved(emptyRemoved)
    setAccount(nextAccount)
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(nextAccount))
    } catch {
      // Keep session state in memory when browser storage is unavailable.
    }
  }

  function logout() {
    setAccount(null)
    setRemoved(emptyRemoved)
    try {
      sessionStorage.removeItem(storageKey)
    } catch {
      // Keep session state in memory when browser storage is unavailable.
    }
  }

  function toggleSavedFilm(list: SavedList, filmId: string) {
    if (!account) return

    const removing = account[list].includes(filmId)
    const saved = removing ? account[list].filter(id => id !== filmId) : [...account[list], filmId]
    setRemoved(previous => {
      const otherIds = previous[list].filter(id => id !== filmId)
      return { ...previous, [list]: removing ? [...otherIds, filmId] : otherIds }
    })
    update({ ...account, [list]: saved })
  }

  return <Session.Provider value={{ ready, account, removed, update, logout, toggleSavedFilm }}>{children}</Session.Provider>
}

export function useDemoSession() {
  const session = useContext(Session)
  if (!session) throw new Error("DemoSession is required")
  return session
}

import "server-only"
import { connection } from "next/server"
import { backendRequest } from "./backend"

export function backendBase() {
  return `${new URL(process.env.BACKEND_URL || "http://127.0.0.1:8000").origin}/api`
}

export async function publicBackend<T>(path: string) {
  await connection()
  return backendRequest<T>(path, { signal: AbortSignal.timeout(10_000) }, backendBase())
}

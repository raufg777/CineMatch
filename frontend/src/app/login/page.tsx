import { AuthForm } from "@/features/demo-session/auth"
import { filmReturnPath } from "@/entities/movie/model"

export const metadata = { title: "Вход" }

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams
  return <AuthForm next={filmReturnPath(typeof next === "string" ? next : undefined)} />
}

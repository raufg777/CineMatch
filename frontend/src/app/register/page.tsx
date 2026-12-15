import { AuthForm } from "@/features/demo-session/auth"
import { filmReturnPath } from "@/entities/movie/model"

export const metadata = { title: "Регистрация" }

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const { next } = await searchParams
  return <AuthForm register next={filmReturnPath(typeof next === "string" ? next : undefined)} />
}

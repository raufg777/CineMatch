import { Account } from "@/views/account/account"
import { publicBackend } from "@/shared/api/backend-server"

export const metadata = { title: "Личный кабинет" }

export default async function AccountPage() {
  return <Account genres={await publicBackend<string[]>("/genres")} />
}

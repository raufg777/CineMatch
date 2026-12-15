import { getMockData } from "@/shared/api/mock-responses"

export async function GET(_request: Request, context: RouteContext<"/api/mocks/[[...path]]">) {
  const { path = [] } = await context.params
  const data = getMockData(path)
  if (data === undefined) {
    return Response.json({ error: "Тестовые данные не найдены" }, { status: 404 })
  }
  return Response.json(data)
}

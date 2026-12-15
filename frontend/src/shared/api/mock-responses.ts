import catalogDemo from "../../../mocks/demo/catalog.json"
import recommendationsDemo from "../../../mocks/demo/recommendations.json"
import films from "../../../mocks/films.json"
import genres from "../../../mocks/genres.json"
import users from "../../../mocks/users.json"

const responses = new Map<string, unknown>([
  ["demo/catalog", catalogDemo],
  ["demo/recommendations", recommendationsDemo],
  ["films", films],
  ["genres", genres],
  ["users", users],
])

export function getMockData(path: readonly string[]) {
  return responses.get(path.join("/").replace(/\.json$/, ""))
}

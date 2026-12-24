import { backendBase } from "@/shared/api/backend-server"

const routes: Record<string, RegExp> = {
  GET: /^(?:movies(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)?|genres|me(?:\/recommendations)?)$/,
  POST: /^auth\/(?:register|login|logout)$/,
  PUT: /^me\/(?:genres|(?:ratings|favorites|watch-later)\/[a-z0-9]+(?:-[a-z0-9]+)*)$/,
  DELETE: /^me\/(?:favorites|watch-later)\/[a-z0-9]+(?:-[a-z0-9]+)*$/,
}

async function proxy(request: Request, context: RouteContext<"/api/backend/[...path]">) {
  const { path } = await context.params
  const target = path.join("/")
  const responseHeaders = new Headers({ "Cache-Control": "no-store" })
  if (!routes[request.method]?.test(target)) {
    return Response.json({ error: { code: "not_found", message: "Маршрут не найден" } }, { status: 404, headers: responseHeaders })
  }
  const headers = new Headers()
  for (const name of ["content-type", "cookie", "origin"]) {
    const value = request.headers.get(name)
    if (value) headers.set(name, value)
  }
  try {
    const response = await fetch(`${backendBase()}/${target}${new URL(request.url).search}`, {
      method: request.method,
      headers,
      body: request.body ? await request.arrayBuffer() : undefined,
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    })
    const contentType = response.headers.get("content-type")
    if (contentType) responseHeaders.set("content-type", contentType)
    for (const cookie of response.headers.getSetCookie()) responseHeaders.append("set-cookie", cookie)
    return new Response(response.body, { status: response.status, headers: responseHeaders })
  } catch {
    return Response.json({ error: { code: "backend_unavailable", message: "Сервис временно недоступен." } }, {
      status: 503, headers: responseHeaders,
    })
  }
}

export { proxy as DELETE, proxy as GET, proxy as POST, proxy as PUT }

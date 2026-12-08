import { vi } from 'vitest'

export type Handler = (body: unknown, url: string) => Response

export function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

export function errorResponse(code: string, status: number, extra: object = {}) {
  return jsonResponse({ error: { code, message: 'x', ...extra } }, status)
}

function readBody(body: unknown): unknown {
  if (body === undefined || body === null) return undefined
  if (typeof FormData !== 'undefined' && body instanceof FormData) return body
  return JSON.parse(String(body))
}

/**
 * Replaces fetch with a tiny fake server keyed by "METHOD /path". A route written with a query
 * string must match exactly; otherwise the path without its query string is tried.
 * Unknown requests fail the test.
 */
export function mockApi(routes: Record<string, Handler>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const method = init?.method ?? 'GET'
    const handler = routes[`${method} ${url}`] ?? routes[`${method} ${url.split('?')[0]}`]
    if (!handler) throw new Error(`Unexpected request: ${method} ${url}`)
    return handler(readBody(init?.body), url)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

/** The JSON bodies the app sent to one endpoint, in order. */
export function sentTo(fetchMock: ReturnType<typeof mockApi>, method: string, path: string) {
  return fetchMock.mock.calls
    .filter(([input, init]) => String(input) === path && (init?.method ?? 'GET') === method)
    .map(([, init]) => JSON.parse(String(init?.body)))
}

/** Every request made, as "METHOD url" strings. */
export function requests(fetchMock: ReturnType<typeof mockApi>) {
  return fetchMock.mock.calls.map(([input, init]) => `${init?.method ?? 'GET'} ${String(input)}`)
}

export function requested(fetchMock: ReturnType<typeof mockApi>, path: string) {
  return fetchMock.mock.calls.some(([input]) => String(input) === path)
}

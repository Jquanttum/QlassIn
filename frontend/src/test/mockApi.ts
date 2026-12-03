import { vi } from 'vitest'

export type Handler = (body: unknown) => Response

export function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

export function errorResponse(code: string, status: number, extra: object = {}) {
  return jsonResponse({ error: { code, message: 'x', ...extra } }, status)
}

/** Replaces fetch with a tiny fake server keyed by "METHOD /path". Unknown requests fail the test. */
export function mockApi(routes: Record<string, Handler>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${String(input)}`
    const handler = routes[key]
    if (!handler) throw new Error(`Unexpected request: ${key}`)
    return handler(init?.body ? JSON.parse(String(init.body)) : undefined)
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

export function requested(fetchMock: ReturnType<typeof mockApi>, path: string) {
  return fetchMock.mock.calls.some(([input]) => String(input) === path)
}

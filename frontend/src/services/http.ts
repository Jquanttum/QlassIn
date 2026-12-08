export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly retryAfterSeconds?: number
  readonly details?: unknown

  constructor(
    status: number,
    code: string,
    message: string,
    retryAfterSeconds?: number,
    details?: unknown,
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.retryAfterSeconds = retryAfterSeconds
    this.details = details
  }
}

interface ErrorBody {
  error?: { code?: string; message?: string; retry_after_seconds?: number; details?: unknown }
}

// Sent when a signed-in request finds the session has ended, so the app can return to sign-in.
export const SESSION_EXPIRED_EVENT = 'qlassin:session-expired'

const CSRF_COOKIE = 'csrftoken'
const CSRF_ENDPOINT = '/api/v1/auth/csrf/'

export function readCookie(name: string): string | null {
  for (const part of document.cookie.split('; ')) {
    if (part.startsWith(`${name}=`)) {
      return decodeURIComponent(part.slice(name.length + 1))
    }
  }
  return null
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    return null
  }
}

async function send(method: string, path: string, body?: unknown): Promise<unknown> {
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData
  const headers: Record<string, string> = { Accept: 'application/json' }
  // A file upload must not set Content-Type: the browser adds it, with the multipart boundary.
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json'
  if (method !== 'GET') {
    // Read the cookie on every request: Django rotates the token at sign-in.
    const token = readCookie(CSRF_COOKIE)
    if (token) headers['X-CSRFToken'] = token
  }

  let response: Response
  try {
    response = await fetch(path, {
      method,
      headers,
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
      credentials: 'same-origin',
    })
  } catch {
    throw new ApiError(0, 'network_error', 'Cannot reach the QlassIn server.')
  }

  if (response.status === 204) return null

  const data = await readJson(response)
  if (response.ok) return data

  const error = (data as ErrorBody | null)?.error
  if (error?.code === 'not_authenticated' && !path.startsWith('/api/v1/auth/')) {
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
  }
  throw new ApiError(
    response.status,
    error?.code ?? 'error',
    error?.message ?? 'Something went wrong.',
    error?.retry_after_seconds,
    error?.details,
  )
}

async function ensureCsrfCookie(force = false): Promise<void> {
  if (!force && readCookie(CSRF_COOKIE)) return
  await send('GET', CSRF_ENDPOINT)
}

export async function apiGet<T>(path: string): Promise<T> {
  return (await send('GET', path)) as T
}

async function apiWrite<T>(method: string, path: string, body?: unknown): Promise<T> {
  await ensureCsrfCookie()
  try {
    return (await send(method, path, body)) as T
  } catch (error) {
    if (error instanceof ApiError && error.code === 'csrf_failed') {
      // The token went stale (for example after sign-in). Fetch a fresh one, once.
      await ensureCsrfCookie(true)
      return (await send(method, path, body)) as T
    }
    throw error
  }
}

export function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return apiWrite<T>('POST', path, body)
}

export function apiPatch<T>(path: string, body: unknown): Promise<T> {
  return apiWrite<T>('PATCH', path, body)
}

export function apiDelete(path: string): Promise<null> {
  return apiWrite<null>('DELETE', path)
}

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
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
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
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
    })
  } catch {
    throw new ApiError(0, 'network_error', 'Cannot reach the QlassIn server.')
  }

  if (response.status === 204) return null

  const data = await readJson(response)
  if (response.ok) return data

  const error = (data as ErrorBody | null)?.error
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

export async function apiPost<T>(path: string, body?: unknown): Promise<T> {
  await ensureCsrfCookie()
  try {
    return (await send('POST', path, body)) as T
  } catch (error) {
    if (error instanceof ApiError && error.code === 'csrf_failed') {
      // The token went stale (for example after sign-in). Fetch a fresh one, once.
      await ensureCsrfCookie(true)
      return (await send('POST', path, body)) as T
    }
    throw error
  }
}

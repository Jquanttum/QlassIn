import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, SESSION_EXPIRED_EVENT, apiDelete, apiGet, apiPatch, apiPost, readCookie } from './http'

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function clearCsrfCookie() {
  document.cookie = 'csrftoken=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
}

function headersOf(fetchMock: ReturnType<typeof vi.fn>, call: number): Record<string, string> {
  return (fetchMock.mock.calls[call][1] as RequestInit).headers as Record<string, string>
}

beforeEach(clearCsrfCookie)

afterEach(() => {
  vi.unstubAllGlobals()
  clearCsrfCookie()
})

describe('readCookie', () => {
  it('returns the cookie value, or null when it is absent', () => {
    document.cookie = 'csrftoken=abc123; path=/'
    expect(readCookie('csrftoken')).toBe('abc123')
    expect(readCookie('missing')).toBeNull()
  })
})

describe('apiPost', () => {
  it('fetches a CSRF cookie first when none exists, then sends it as a header', async () => {
    const fetchMock = vi.fn().mockImplementation(async (path: string) => {
      if (path === '/api/v1/auth/csrf/') {
        document.cookie = 'csrftoken=fresh-token; path=/'
        return jsonResponse({ detail: 'CSRF cookie set.' })
      }
      return jsonResponse({ ok: true })
    })
    vi.stubGlobal('fetch', fetchMock)

    await apiPost('/api/v1/auth/login/', { email: 'a@example.com', password: 'x' })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/auth/csrf/')
    expect(headersOf(fetchMock, 1)['X-CSRFToken']).toBe('fresh-token')
  })

  it('reads the cookie again on each request, so a rotated token is used', async () => {
    document.cookie = 'csrftoken=first; path=/'
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ ok: true }))
    vi.stubGlobal('fetch', fetchMock)

    await apiPost('/api/v1/auth/login/', {})
    document.cookie = 'csrftoken=rotated; path=/'
    await apiPost('/api/v1/auth/logout/')

    expect(headersOf(fetchMock, 0)['X-CSRFToken']).toBe('first')
    expect(headersOf(fetchMock, 1)['X-CSRFToken']).toBe('rotated')
  })

  it('refreshes the token and retries once when the server says it is stale', async () => {
    document.cookie = 'csrftoken=stale; path=/'
    let posts = 0
    const fetchMock = vi.fn().mockImplementation(async (path: string) => {
      if (path === '/api/v1/auth/csrf/') {
        document.cookie = 'csrftoken=renewed; path=/'
        return jsonResponse({ detail: 'CSRF cookie set.' })
      }
      posts += 1
      if (posts === 1) {
        return jsonResponse({ error: { code: 'csrf_failed', message: 'x' } }, 403)
      }
      return jsonResponse({ ok: true })
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(apiPost('/api/v1/auth/logout/')).resolves.toEqual({ ok: true })
    expect(posts).toBe(2)
  })

  it('turns the API error shape into an ApiError', async () => {
    document.cookie = 'csrftoken=t; path=/'
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(
          { error: { code: 'rate_limited', message: 'Slow down', retry_after_seconds: 42 } },
          429,
        ),
      ),
    )

    const error = await apiPost('/api/v1/auth/login/', {}).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 429, code: 'rate_limited', retryAfterSeconds: 42 })
  })

  it('keeps the error details so screens can react to them', async () => {
    document.cookie = 'csrftoken=t; path=/'
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(
          {
            error: {
              code: 'duplicate_name',
              message: 'x',
              details: { kind: 'institution', existing_id: 'abc' },
            },
          },
          409,
        ),
      ),
    )

    const error = await apiPost('/api/v1/auth/signup/lecturer/', {}).catch((e: unknown) => e)
    expect(error).toMatchObject({
      status: 409,
      code: 'duplicate_name',
      details: { kind: 'institution', existing_id: 'abc' },
    })
  })

  it('reports a network failure as network_error', async () => {
    document.cookie = 'csrftoken=t; path=/'
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))

    const error = await apiPost('/api/v1/auth/login/', {}).catch((e: unknown) => e)
    expect(error).toMatchObject({ status: 0, code: 'network_error' })
  })

  it('returns null for an empty 204 response', async () => {
    document.cookie = 'csrftoken=t; path=/'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })))
    await expect(apiPost('/api/v1/auth/logout/')).resolves.toBeNull()
  })
})

describe('apiGet', () => {
  it('does not send a CSRF header on GET requests', async () => {
    document.cookie = 'csrftoken=t; path=/'
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ ok: true }))
    vi.stubGlobal('fetch', fetchMock)

    await apiGet('/api/v1/auth/me/')

    expect(headersOf(fetchMock, 0)['X-CSRFToken']).toBeUndefined()
  })
})

describe('other write methods and uploads', () => {
  it('sends PATCH and DELETE with the CSRF token', async () => {
    document.cookie = 'csrftoken=t; path=/'
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ ok: true }))
    vi.stubGlobal('fetch', fetchMock)

    await apiPatch('/api/v1/courses/1/', { title: 'New' })
    await apiDelete('/api/v1/courses/1/roster/2/')

    expect((fetchMock.mock.calls[0][1] as RequestInit).method).toBe('PATCH')
    expect(headersOf(fetchMock, 0)['X-CSRFToken']).toBe('t')
    expect((fetchMock.mock.calls[1][1] as RequestInit).method).toBe('DELETE')
    expect(headersOf(fetchMock, 1)['X-CSRFToken']).toBe('t')
  })

  it('lets the browser set the content type for file uploads', async () => {
    document.cookie = 'csrftoken=t; path=/'
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ ok: true }))
    vi.stubGlobal('fetch', fetchMock)
    const form = new FormData()
    form.append('file', new File(['a,b'], 'roster.csv'))

    await apiPost('/api/v1/courses/1/roster/import/', form)

    const init = fetchMock.mock.calls[0][1] as RequestInit
    expect(init.body).toBe(form)
    expect(headersOf(fetchMock, 0)['Content-Type']).toBeUndefined()
    expect(headersOf(fetchMock, 0)['X-CSRFToken']).toBe('t')
  })
})

describe('session expiry', () => {
  it('announces an ended session for normal requests', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({ error: { code: 'not_authenticated', message: 'x' } }, 403)),
    )
    const heard = vi.fn()
    window.addEventListener(SESSION_EXPIRED_EVENT, heard)

    await apiGet('/api/v1/courses/').catch(() => null)
    expect(heard).toHaveBeenCalledTimes(1)

    await apiGet('/api/v1/auth/me/').catch(() => null)  // the start-up check is expected to fail when signed out
    expect(heard).toHaveBeenCalledTimes(1)
    window.removeEventListener(SESSION_EXPIRED_EVENT, heard)
  })
})

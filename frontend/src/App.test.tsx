import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'

type Handler = () => Response

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function errorResponse(code: string, status: number, extra: object = {}) {
  return jsonResponse({ error: { code, message: 'x', ...extra } }, status)
}

const LECTURER = {
  user: { id: 'u1', full_name: 'Ama Mensah', email: 'ama@example.com' },
  memberships: [
    {
      id: 'm1',
      role: 'lecturer',
      member_id: '',
      verified: false,
      department: { id: 'd1', name: 'Physics' },
      institution: {
        id: 'i1',
        name: 'Test University',
        code: 'test-university',
        verification: 'self_declared',
      },
    },
  ],
}

const HEALTHY = () => jsonResponse({ status: 'ok', database: 'ok', service: 'qlassin-api' })

function mockApi(routes: Record<string, Handler>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${String(input)}`
    const handler = routes[key]
    if (!handler) throw new Error(`Unexpected request: ${key}`)
    return handler()
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function fillAndSubmit(email: string, password: string) {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
}

beforeEach(() => {
  document.cookie = 'csrftoken=test-token; path=/'
})

afterEach(() => {
  vi.unstubAllGlobals()
  document.cookie = 'csrftoken=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
})

describe('signing in and out', () => {
  it('shows the sign-in form to a visitor who is not signed in', async () => {
    mockApi({
      'GET /api/v1/auth/me/': () => errorResponse('not_authenticated', 403),
      'GET /api/v1/health/': HEALTHY,
    })
    render(<App />)
    expect(await screen.findByLabelText('Email')).toBeInTheDocument()
    expect(screen.getByLabelText('Password')).toBeInTheDocument()
  })

  it('goes straight to the dashboard when a session already exists', async () => {
    mockApi({
      'GET /api/v1/auth/me/': () => jsonResponse(LECTURER),
      'GET /api/v1/health/': HEALTHY,
    })
    render(<App />)
    expect(await screen.findByText('Welcome, Ama Mensah')).toBeInTheDocument()
    expect(screen.getByText('Lecturer at Test University (Physics)')).toBeInTheDocument()
    expect(screen.getByText('Awaiting confirmation')).toBeInTheDocument()
  })

  it('signs in with the right details and shows the dashboard', async () => {
    const fetchMock = mockApi({
      'GET /api/v1/auth/me/': () => errorResponse('not_authenticated', 403),
      'GET /api/v1/health/': HEALTHY,
      'POST /api/v1/auth/login/': () => jsonResponse(LECTURER),
    })
    render(<App />)
    await screen.findByLabelText('Email')
    fillAndSubmit('ama@example.com', 'Correct-horse-battery-9')

    expect(await screen.findByText('Welcome, Ama Mensah')).toBeInTheDocument()
    const login = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')
    expect(JSON.parse(login![1]!.body as string)).toEqual({
      email: 'ama@example.com',
      password: 'Correct-horse-battery-9',
    })
  })

  it('explains a wrong password and clears the password field', async () => {
    mockApi({
      'GET /api/v1/auth/me/': () => errorResponse('not_authenticated', 403),
      'GET /api/v1/health/': HEALTHY,
      'POST /api/v1/auth/login/': () => errorResponse('invalid_credentials', 401),
    })
    render(<App />)
    await screen.findByLabelText('Email')
    fillAndSubmit('ama@example.com', 'wrong-password')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The email or password is not correct.',
    )
    expect(screen.getByLabelText('Password')).toHaveValue('')
    expect(screen.getByLabelText('Email')).toHaveValue('ama@example.com')
  })

  it('tells the user how long to wait when they are rate limited', async () => {
    mockApi({
      'GET /api/v1/auth/me/': () => errorResponse('not_authenticated', 403),
      'GET /api/v1/health/': HEALTHY,
      'POST /api/v1/auth/login/': () => errorResponse('rate_limited', 429, { retry_after_seconds: 30 }),
    })
    render(<App />)
    await screen.findByLabelText('Email')
    fillAndSubmit('ama@example.com', 'whatever-1')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many attempts. Please wait 30 seconds and try again.',
    )
  })

  it('does not call the server when the form is empty', async () => {
    const fetchMock = mockApi({
      'GET /api/v1/auth/me/': () => errorResponse('not_authenticated', 403),
      'GET /api/v1/health/': HEALTHY,
    })
    render(<App />)
    await screen.findByLabelText('Email')
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Enter your email and password.')
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
  })

  it('signs out and returns to the sign-in form', async () => {
    mockApi({
      'GET /api/v1/auth/me/': () => jsonResponse(LECTURER),
      'GET /api/v1/health/': HEALTHY,
      'POST /api/v1/auth/logout/': () => new Response(null, { status: 204 }),
    })
    render(<App />)
    await screen.findByText('Welcome, Ama Mensah')
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))

    expect(await screen.findByLabelText('Email')).toBeInTheDocument()
  })

  it('keeps the user signed in and says so when sign-out cannot reach the server', async () => {
    mockApi({
      'GET /api/v1/auth/me/': () => jsonResponse(LECTURER),
      'GET /api/v1/health/': HEALTHY,
      'POST /api/v1/auth/logout/': () => {
        throw new TypeError('Failed to fetch')
      },
    })
    render(<App />)
    await screen.findByText('Welcome, Ama Mensah')
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not sign you out.')
    expect(screen.getByText('Welcome, Ama Mensah')).toBeInTheDocument()
  })

  it('shows a clear message when the server cannot be reached at start-up, and recovers', async () => {
    let attempts = 0
    mockApi({
      'GET /api/v1/auth/me/': () => {
        attempts += 1
        if (attempts === 1) throw new TypeError('Failed to fetch')
        return errorResponse('not_authenticated', 403)
      },
      'GET /api/v1/health/': HEALTHY,
    })
    render(<App />)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Cannot reach the QlassIn server. Check that the backend is running.',
    )

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(screen.getByLabelText('Email')).toBeInTheDocument())
  })
})

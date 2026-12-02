import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ServerStatus from './ServerStatus'

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('server status card', () => {
  it('shows a connected message when the API is healthy', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({ status: 'ok', database: 'ok', service: 'qlassin-api' }),
      ),
    )
    render(<ServerStatus />)
    expect(
      await screen.findByText('Connected. The QlassIn server and its database are working.'),
    ).toBeInTheDocument()
  })

  it('warns when the server is up but the database is not', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({ status: 'degraded', database: 'unavailable' }, 503),
      ),
    )
    render(<ServerStatus />)
    expect(
      await screen.findByText('The QlassIn server is running, but its database is not available.'),
    ).toBeInTheDocument()
  })

  it('reports an unreachable server and recovers when retried', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(jsonResponse({ status: 'ok', database: 'ok' }))
    vi.stubGlobal('fetch', fetchMock)
    render(<ServerStatus />)

    expect(
      await screen.findByText('Cannot reach the QlassIn server. Check that the backend is running.'),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(
      await screen.findByText('Connected. The QlassIn server and its database are working.'),
    ).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})

export interface HealthResponse {
  status: string
  database: string
  service?: string
}

// Returns the health body for both 200 (ok) and 503 (degraded).
// Throws if the server cannot be reached or answers with something unexpected.
export async function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const response = await fetch('/api/v1/health/', {
    signal,
    headers: { Accept: 'application/json' },
  })
  if (!response.ok && response.status !== 503) {
    throw new Error(`Unexpected response (${response.status})`)
  }
  return (await response.json()) as HealthResponse
}

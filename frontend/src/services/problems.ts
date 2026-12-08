import { ApiError } from './http'

export function collectMessages(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (Array.isArray(value)) return value.flatMap(collectMessages)
  if (value && typeof value === 'object') return Object.values(value).flatMap(collectMessages)
  return []
}

/** A plain-language sentence for any API failure. Server messages are already written for people. */
export function describeApiError(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'network_error':
        return 'Cannot reach the QlassIn server. Check your connection and try again.'
      case 'rate_limited':
        return error.retryAfterSeconds
          ? `Too many attempts. Please wait ${error.retryAfterSeconds} seconds and try again.`
          : 'Too many attempts. Please wait a moment and try again.'
      case 'not_authenticated':
        return 'Your session has ended. Please sign in again.'
      case 'csrf_failed':
        return 'Your session could not be verified. Refresh the page and try again.'
      case 'forbidden':
        return 'You do not have permission to do that.'
      case 'not_found':
        return 'We could not find that. It may have been removed.'
      default:
        break
    }
    if (error.status >= 500) return 'The QlassIn server had a problem. Please try again shortly.'
    if (error.code !== 'error' && error.code !== 'validation_error' && error.message) return error.message
  }
  return 'Something went wrong. Please try again.'
}

/** Field name -> message, taken from a validation_error response (empty for any other error). */
export function fieldProblems(error: unknown): Record<string, string> {
  const result: Record<string, string> = {}
  if (error instanceof ApiError && error.code === 'validation_error' && error.details) {
    if (typeof error.details === 'object') {
      for (const [field, value] of Object.entries(error.details)) {
        const messages = collectMessages(value)
        if (messages.length > 0) result[field] = messages.join(' ')
      }
    }
  }
  return result
}

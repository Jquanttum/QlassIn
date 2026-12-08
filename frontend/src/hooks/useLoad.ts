import { useCallback, useEffect, useRef, useState } from 'react'

interface Settled<T> {
  key: string
  data?: T
  error?: unknown
}

export interface LoadState<T> {
  data: T | null
  error: unknown
  loading: boolean
  reload: () => void
}

/**
 * Loads data whenever `key` changes (or reload() is called). Stale answers are ignored,
 * and data from an older key is never shown for a newer one.
 */
export function useLoad<T>(key: string, load: () => Promise<T>): LoadState<T> {
  const [settled, setSettled] = useState<Settled<T> | null>(null)
  const [round, setRound] = useState(0)
  const loader = useRef(load)
  useEffect(() => {
    loader.current = load
  })

  const fullKey = `${key}#${round}`
  useEffect(() => {
    let cancelled = false
    loader.current().then(
      (data) => {
        if (!cancelled) setSettled({ key: fullKey, data })
      },
      (error: unknown) => {
        if (!cancelled) setSettled({ key: fullKey, error })
      },
    )
    return () => {
      cancelled = true
    }
  }, [fullKey])

  const reload = useCallback(() => setRound((n) => n + 1), [])
  const current = settled?.key === fullKey ? settled : null
  return {
    data: current && current.error === undefined ? (current.data as T) : null,
    error: current?.error ?? null,
    loading: current === null,
    reload,
  }
}

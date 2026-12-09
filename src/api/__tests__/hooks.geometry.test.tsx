import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useGeometry } from '../hooks'
import { API_REQUEST_BASE_URL } from '../../config'

const GEOMETRY_URL = `${API_REQUEST_BASE_URL}/bunkers/bunker-1/geometry`

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
}

function mockGeometryFetch() {
  // A fresh Response per call: a body can be read only once.
  return vi
    .fn()
    .mockImplementation(() =>
      Promise.resolve(new Response(JSON.stringify({ bunker_id: 'bunker-1' }), { status: 200 })),
    )
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('useGeometry', () => {
  it('refetches /geometry with a revalidating cache mode when the version changes', async () => {
    const fetchMock = mockGeometryFetch()
    vi.stubGlobal('fetch', fetchMock)

    const { rerender } = renderHook(
      ({ version }: { version: string | null }) => useGeometry('bunker-1', version),
      { wrapper: createWrapper(), initialProps: { version: 'v1' } },
    )

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    expect(fetchMock).toHaveBeenCalledWith(GEOMETRY_URL, { cache: 'no-cache' })

    rerender({ version: 'v2' })

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    expect(fetchMock).toHaveBeenLastCalledWith(GEOMETRY_URL, { cache: 'no-cache' })
  })

  it('does not refetch /geometry while the version is unchanged', async () => {
    const fetchMock = mockGeometryFetch()
    vi.stubGlobal('fetch', fetchMock)

    const { result, rerender } = renderHook(
      ({ version }: { version: string | null }) => useGeometry('bunker-1', version),
      { wrapper: createWrapper(), initialProps: { version: 'v1' } },
    )

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(fetchMock).toHaveBeenCalledTimes(1)

    rerender({ version: 'v1' })

    await waitFor(() => expect(result.current.isFetching).toBe(false))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

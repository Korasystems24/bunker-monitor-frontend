import { defineConfig } from 'vitest/config'
import { loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

const DEFAULT_API_BASE_URL = '/api/v1'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '')
  const apiBaseUrl = env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL
  // A full URL (http(s)://host[/path]) yields both a proxy origin and a path; a relative
  // path ("/api/v1") is proxied as is, keeping requests on the dev server origin.
  const apiUrlParts = apiBaseUrl.match(/^(https?:\/\/[^/]+)(\/.*)?$/)
  if (!apiUrlParts && !apiBaseUrl.startsWith('/')) {
    throw new Error(`Invalid VITE_API_BASE_URL: ${apiBaseUrl}`)
  }
  const rawApiPath = apiUrlParts ? (apiUrlParts[2] ?? '/') : apiBaseUrl
  const apiPath = rawApiPath.replace(/\/+$/, '')
  const origin = apiUrlParts?.[1]
  const proxyTarget =
    env.VITE_API_PROXY_TARGET || origin || 'http://localhost:8000'

  return {
    plugins: [react()],
    server: {
      proxy: {
        [apiPath]: {
          target: proxyTarget,
          changeOrigin: true,
        },
      },
    },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./src/test/setup.ts'],
    },
  }
})

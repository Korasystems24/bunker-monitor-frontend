import { describe, expect, it } from 'vitest'
import { apiRequestBaseUrl } from '..'

describe('apiRequestBaseUrl', () => {
  it('relative path is used as is in dev and prod', () => {
    expect(apiRequestBaseUrl('/api/v1', true)).toBe('/api/v1')
    expect(apiRequestBaseUrl('/api/v1', false)).toBe('/api/v1')
  })

  it('strips trailing slashes', () => {
    expect(apiRequestBaseUrl('/api/v1///', false)).toBe('/api/v1')
    expect(apiRequestBaseUrl('http://host:8000/api/v1/', false)).toBe('http://host:8000/api/v1')
  })

  it('full URL in dev keeps only the path (vite proxy)', () => {
    expect(apiRequestBaseUrl('http://host:8000/api/v1', true)).toBe('/api/v1')
    expect(apiRequestBaseUrl('HTTPS://host/api/v1/', true)).toBe('/api/v1')
  })

  it('full URL in prod is requested directly', () => {
    expect(apiRequestBaseUrl('https://host/api/v1', false)).toBe('https://host/api/v1')
  })
})

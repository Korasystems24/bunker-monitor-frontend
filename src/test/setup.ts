import '@testing-library/jest-dom/vitest'

// Node ≥ 25 has its own experimental global `localStorage`: without `--localstorage-file`
// it is undefined and shadows jsdom's. Tests then get no storage at all, so provide an
// in-memory one whenever the environment's storage is missing.
if (typeof globalThis.localStorage?.getItem !== 'function') {
  const items = new Map<string, string>()
  const storage: Storage = {
    get length() {
      return items.size
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => Array.from(items.keys())[index] ?? null,
    removeItem: (key) => {
      items.delete(key)
    },
    setItem: (key, value) => {
      items.set(key, String(value))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: storage,
  })
}

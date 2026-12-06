// Генерация типов из схемы backend (edge-agent: ADR 0001, ARCHITECTURE.md §3).
// Источник — contracts/openapi.json репозитория backend. По умолчанию — соседняя копия
// репозитория; другой путь или URL (raw-файл на зафиксированном коммите) — через OPENAPI_INPUT.
// Генерируются только типы; запросы по-прежнему делает src/api/.
import { defineConfig } from '@hey-api/openapi-ts'

export default defineConfig({
  input: process.env.OPENAPI_INPUT ?? '../bunker-backend-demo/contracts/openapi.json',
  output: { path: 'src/types/generated' },
  plugins: ['@hey-api/typescript'],
})

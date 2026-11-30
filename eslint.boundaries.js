// Границы слоёв фронтенда (edge-agent: docs/architecture/ARCHITECTURE.md §1, §6, §7; ADR 0001).
// Слои снизу вверх: types, config → lib → api → components → features/*; App.tsx и main.tsx — корень.
// В flat config параметры одного правила для файла заменяются, а не складываются, поэтому
// блоки собираются из общих списков, а исключения идут отдельными блоками строго после основных.
// Исключения Э-Ф1…Э-Ф3 убирать по одному, новых не добавлять.

const THREE = ['three', 'three/**', '@react-three/*']
// И '../api', и '../api/x'.
const dir = (name) => [`**/${name}`, `**/${name}/**`]
const FEATURES = ['overview', 'dashboard', 'history', 'alerts', '3d']
const otherFeatures = (f) => FEATURES.filter((o) => o !== f).flatMap(dir)

const block = (files, banned, allowed = []) => ({
  files,
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: banned.filter((p) => !allowed.includes(p)),
            message: 'Импорт против слоя (docs/architecture/ARCHITECTURE.md §1).',
          },
        ],
      },
    ],
  },
})

const DYNAMIC_IMPORT_ENTRY = 'src/features/dashboard/DashboardPage.tsx'

export const boundaries = [
  block(['src/types/**', 'src/config/**'], [
    ...dir('api'),
    ...dir('components'),
    ...dir('features'),
    ...dir('lib'),
    ...THREE,
  ]),
  block(['src/lib/**'], [...dir('api'), ...dir('components'), ...dir('features'), 'react', ...THREE]),
  block(['src/api/**'], [...dir('components'), ...dir('features'), ...THREE]),
  block(['src/components/**'], [...dir('api'), ...dir('features'), ...THREE]),
  ...FEATURES.map((f) =>
    block([`src/features/${f}/**`], [...otherFeatures(f), ...(f === '3d' ? [] : THREE)]),
  ),

  // Э-Ф1: общий Header берёт колокольчик из features/alerts (src/components/Header.tsx:5).
  block(
    ['src/components/Header.tsx'],
    [...dir('api'), ...FEATURES.filter((f) => f !== 'alerts').flatMap(dir), ...THREE],
  ),
  // Э-Ф2: 3D берёт подсказку из dashboard (src/features/3d/BeamMarkers.tsx:9).
  block(['src/features/3d/BeamMarkers.tsx'], otherFeatures('3d').filter((p) => !p.includes('dashboard'))),

  // import() правило no-restricted-imports не видит — закрываем отдельно.
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/__tests__/**', 'src/test/**', DYNAMIC_IMPORT_ENTRY],
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: 'ImportExpression', message: 'import() разрешён только в DashboardPage (ARCHITECTURE.md §7, Э-Ф3).' },
      ],
    },
  },
  // Э-Ф3: dashboard → 3d через import() (src/features/dashboard/DashboardPage.tsx:18-20).
  {
    files: [DYNAMIC_IMPORT_ENTRY],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ImportExpression[source.value!="../3d/Scene3DPanel"]',
          message: 'import() в DashboardPage — только ../3d/Scene3DPanel (Э-Ф3).',
        },
      ],
    },
  },
]

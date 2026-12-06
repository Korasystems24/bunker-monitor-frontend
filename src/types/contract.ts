// Сверка ручных типов с контрактом backend (edge-agent: ADR 0001, ARCHITECTURE.md §3).
// Только типы, в бандл не попадает. Если backend поменял схему: npm run gen:api, затем tsc
// покажет, какой ручной тип разошёлся с контрактом.
//
// Сгенерированные типы помечают поля со значением по умолчанию как необязательные (`?:`),
// хотя backend отдаёт их всегда, поэтому сравниваем с DeepRequired<...>.
// Направления проверки:
//   «ответ → ручной тип»: всё, что шлёт backend, помещается в ручной тип (иначе фронт врёт о данных);
//   «ручной тип → ответ»: в ручном типе нет полей, которых backend не шлёт.
// Ручные типы местами уже контракта по значениям (period, severity) — там проверка в одну сторону.
import type * as Api from './generated'
import type {
  Beam,
  BuildupAnalysis,
  BuildupZone,
  BunkerInfo,
  BunkerStats,
  EdgeNode,
  Health,
  Measurement,
  MeasurementSummary,
  MeasurementsPage,
} from './index'

type DeepRequired<T> = T extends Array<infer U>
  ? Array<DeepRequired<U>>
  : T extends object
    ? { [K in keyof T]-?: DeepRequired<T[K]> }
    : T

type Extends<A, B> = [A] extends [B] ? true : false
type Same<A, B> = Extends<A, B> extends true ? Extends<B, A> : false
type Check<T extends true> = T

// Оба направления.
export type ContractChecks = [
  Check<Same<DeepRequired<Api.BunkerOut>, BunkerInfo>>,
  Check<Same<DeepRequired<Api.BeamReadingOut>, Beam>>,
  Check<Same<DeepRequired<Api.LatestMeasurementOut>, Measurement>>,
  Check<Same<DeepRequired<Api.MeasurementOut>, MeasurementSummary>>,
  Check<Same<DeepRequired<Api.MeasurementsPageOut>, MeasurementsPage>>,
  Check<Same<DeepRequired<Api.AxisZoneOut>, BuildupZone>>,
  // Ручной тип уже: period — 'day' | 'week' | 'month'.
  Check<Extends<BunkerStats, DeepRequired<Api.StatsOut>>>,
  // Ручной тип не несёт algorithm_version — фронт его пока не показывает.
  Check<Extends<DeepRequired<Api.BuildupOut>, BuildupAnalysis>>,
]

// Известные расхождения. @ts-expect-error сломает tsc, когда расхождение исправят, —
// тогда перенести проверку в ContractChecks.
export type KnownDrift = [
  // backend: last_pulse, cpu, ram, disk могут быть null (EdgePcOut); ручной EdgeNode — нет.
  // @ts-expect-error расхождение EdgeNode ↔ EdgePcOut
  Check<Extends<DeepRequired<Api.EdgePcOut>, EdgeNode>>,
  // @ts-expect-error то же через Health ↔ EdgeHealthOut
  Check<Extends<DeepRequired<Api.EdgeHealthOut>, Health>>,
]

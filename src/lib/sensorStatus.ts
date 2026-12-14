/**
 * Sensor fault flag from `/measurements/latest`.
 * 0 — норма; null/нет поля — старый edgepc (норма); 1–3 — коды Limaco; 98/99 — коды edgepc.
 * Любой код >= 1: лучи (а значит, высоты и точки в 3D) недостоверны.
 */
export function isSensorFault(
  measurement: { sensor_status?: number | null } | undefined | null,
): boolean {
  const status = measurement?.sensor_status
  return status != null && status >= 1
}

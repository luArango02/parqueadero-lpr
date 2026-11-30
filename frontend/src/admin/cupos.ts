// Texto que confirma al administrador qué cambió al ajustar un cupo.
export function resumenAjuste(r: {
  total: number
  habilitados: string[]
  creados: string[]
  retirados: string[]
}): string {
  const partes: string[] = []
  if (r.creados.length) partes.push(`se crearon ${r.creados.join(', ')}`)
  if (r.habilitados.length) partes.push(`se habilitaron ${r.habilitados.join(', ')}`)
  if (r.retirados.length) partes.push(`quedaron fuera de servicio ${r.retirados.join(', ')}`)
  return partes.length
    ? `Cupo actualizado a ${r.total}: ${partes.join('; ')}.`
    : `El cupo ya era ${r.total}; no hubo cambios.`
}

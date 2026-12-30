import type { Columns } from './log'

/** Lector de CSV: comillas, saltos de línea dentro de una celda y separador detectado en la cabecera. */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, '')
  const header = source.slice(0, source.search(/\r?\n|$/))
  const separator = [',', ';', '\t'].reduce((best, s) => (header.split(s).length > header.split(best).length ? s : best))
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < source.length; i++) {
    const char = source[i]
    if (quoted) {
      if (char !== '"') cell += char
      else if (source[i + 1] === '"') (cell += '"'), i++
      else quoted = false
    } else if (char === '"' && cell === '') quoted = true
    else if (char === separator) row.push(cell), (cell = '')
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += char
  }
  if (cell !== '' || row.length > 0) rows.push([...row, cell])
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

const HINTS: [keyof Columns, RegExp][] = [
  ['caseId', /^(case|caso|id|ticket|pedido|orden|solicitud|expediente|n[uú]mero)/i],
  ['activity', /(activ|event|evento|estado|status|etapa|paso|tarea|concept:name)/i],
  ['time', /(time|fecha|hora|date|timestamp|inicio)/i],
  ['resource', /(resource|recurso|usuario|user|persona|responsable|agente|org)/i],
]

/** Propone qué columna es cada cosa según el nombre de la cabecera. */
export function guessColumns(header: string[]): Columns {
  const guess: Partial<Record<keyof Columns, number>> = {}
  const taken = new Set<number>()
  for (const [field, pattern] of HINTS) {
    const index = header.findIndex((name, i) => !taken.has(i) && pattern.test(name.trim()))
    if (index >= 0) (guess[field] = index), taken.add(index)
  }
  return { caseId: guess.caseId ?? 0, activity: guess.activity ?? 1, time: guess.time ?? 2, resource: guess.resource ?? null }
}

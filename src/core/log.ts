export interface Event {
  activity: string
  time: number
  resource: string
}

export interface Case {
  id: string
  events: Event[]
}

export interface EventLog {
  cases: Case[]
  activities: string[]
}

export interface Columns {
  caseId: number
  activity: number
  time: number
  resource: number | null
}

export interface ReadResult {
  log: EventLog
  rejected: { line: number; reason: string }[]
}

export function buildLog(rows: { caseId: string; activity: string; time: number; resource?: string }[]): EventLog {
  const byCase = new Map<string, Event[]>()
  for (const row of rows) {
    const events = byCase.get(row.caseId) ?? []
    events.push({ activity: row.activity, time: row.time, resource: row.resource ?? '' })
    byCase.set(row.caseId, events)
  }
  const cases = [...byCase].map(([id, events]) => ({
    id,
    // sort es estable: los eventos con la misma hora conservan el orden del archivo.
    events: events.sort((a, b) => a.time - b.time),
  }))
  cases.sort((a, b) => a.events[0].time - b.events[0].time)
  return { cases, activities: [...new Set(cases.flatMap((c) => c.events.map((e) => e.activity)))] }
}

/** Lee una fecha ISO (2026-03-01 08:30) o local (01/03/2026 08:30). Devuelve null si no es una fecha real. */
export function parseTime(text: string): number | null {
  const value = text.trim()
  const local = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(value)
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/.exec(value)
  if (!local && !iso) return null
  const [year, month, day] = local ? [+local[3], +local[2], +local[1]] : [+iso![1], +iso![2], +iso![3]]
  const [hour, minute, second] = (local ?? iso)!.slice(4, 7).map((part) => Number(part ?? 0))
  const time = Date.UTC(year, month - 1, day, hour, minute, second)
  const date = new Date(time)
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day || hour > 23 || minute > 59 || second > 59) return null
  const zone = iso?.[7]
  if (!zone || zone === 'Z') return time
  const [, sign, h, m] = /([+-])(\d{2}):?(\d{2})/.exec(zone)!
  return time - (sign === '-' ? -1 : 1) * (Number(h) * 60 + Number(m)) * 60_000
}

export function readLog(table: string[][], columns: Columns): ReadResult {
  const rejected: ReadResult['rejected'] = []
  const rows = table.slice(1).flatMap((cells, index) => {
    const line = index + 2
    const caseId = cells[columns.caseId]?.trim()
    const activity = cells[columns.activity]?.trim()
    const time = parseTime(cells[columns.time] ?? '')
    if (!caseId) return rejected.push({ line, reason: 'Falta el caso' }), []
    if (!activity) return rejected.push({ line, reason: 'Falta la actividad' }), []
    if (time === null) return rejected.push({ line, reason: `Fecha no reconocida: “${cells[columns.time] ?? ''}”` }), []
    return [{ caseId, activity, time, resource: columns.resource === null ? '' : (cells[columns.resource]?.trim() ?? '') }]
  })
  return { log: buildLog(rows), rejected }
}

/** Conserva solo las actividades indicadas; los casos que quedan vacíos salen del registro. */
export function project(log: EventLog, keep: Set<string>): EventLog {
  return {
    cases: log.cases
      .map((c) => ({ id: c.id, events: c.events.filter((e) => keep.has(e.activity)) }))
      .filter((c) => c.events.length > 0),
    activities: log.activities.filter((a) => keep.has(a)),
  }
}

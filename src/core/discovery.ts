import { project, type EventLog } from './log'

export const START = '▶'
export const END = '■'

export interface Edge {
  from: string
  to: string
  count: number
  cases: number
  median: number
  p90: number
  total: number
}

export interface Node {
  activity: string
  count: number
  cases: number
}

export interface ProcessMap {
  nodes: Node[]
  edges: Edge[]
  cases: number
}

export const edgeKey = (from: string, to: string) => `${from}\u0000${to}`

export function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0
  const position = (sorted.length - 1) * q
  const low = Math.floor(position)
  return sorted[low] + ((sorted[low + 1] ?? sorted[low]) - sorted[low]) * (position - low)
}

/** Grafo de sucesión directa: qué actividad sigue a cuál, cuántas veces y cuánto tarda. */
export function discover(log: EventLog): ProcessMap {
  const nodes = new Map<string, { count: number; cases: Set<string> }>()
  const edges = new Map<string, { from: string; to: string; waits: number[]; cases: Set<string> }>()
  const connect = (from: string, to: string, wait: number, id: string) => {
    const key = edgeKey(from, to)
    let edge = edges.get(key)
    if (!edge) edges.set(key, (edge = { from, to, waits: [], cases: new Set() }))
    edge.waits.push(wait)
    edge.cases.add(id)
  }
  for (const { id, events } of log.cases) {
    events.forEach((event, i) => {
      let node = nodes.get(event.activity)
      if (!node) nodes.set(event.activity, (node = { count: 0, cases: new Set() }))
      node.count++
      node.cases.add(id)
      connect(events[i - 1]?.activity ?? START, event.activity, i === 0 ? 0 : event.time - events[i - 1].time, id)
    })
    connect(events.at(-1)!.activity, END, 0, id)
  }
  return {
    cases: log.cases.length,
    nodes: [...nodes].map(([activity, n]) => ({ activity, count: n.count, cases: n.cases.size })),
    edges: [...edges.values()].map(({ from, to, waits, cases }) => {
      waits.sort((a, b) => a - b)
      return {
        from,
        to,
        count: waits.length,
        cases: cases.size,
        median: quantile(waits, 0.5),
        p90: quantile(waits, 0.9),
        total: waits.reduce((sum, w) => sum + w, 0),
      }
    }),
  }
}

/** Las actividades más frecuentes. `share` va de 0 a 1 y siempre queda al menos una. */
export function topActivities(log: EventLog, share: number): Set<string> {
  const nodes = discover(log).nodes.sort((a, b) => b.cases - a.cases || b.count - a.count)
  return new Set(nodes.slice(0, Math.max(1, Math.ceil(nodes.length * share))).map((n) => n.activity))
}

/**
 * Quita caminos poco frecuentes sin dejar actividades sueltas: se queda con un bosque de
 * caminos desde el inicio y otro hacia el final, y luego suma los más usados.
 */
export function simplify(map: ProcessMap, share: number): ProcessMap {
  const ranked = map.edges.filter((e) => e.from !== e.to).sort((a, b) => b.count - a.count)
  const kept = new Set<Edge>()
  const grow = (root: string, near: 'from' | 'to', far: 'from' | 'to') => {
    const reached = new Set([root])
    for (;;) {
      const next = ranked.find((e) => reached.has(e[near]) && !reached.has(e[far]))
      if (!next) return
      reached.add(next[far])
      kept.add(next)
    }
  }
  grow(START, 'from', 'to')
  grow(END, 'to', 'from')
  const target = Math.max(kept.size, Math.ceil(map.edges.length * share))
  for (const edge of [...map.edges].sort((a, b) => b.count - a.count)) {
    if (kept.size >= target) break
    kept.add(edge)
  }
  return { ...map, edges: map.edges.filter((e) => kept.has(e)) }
}

export interface Variant {
  path: string[]
  caseIds: string[]
  share: number
  median: number
}

export function variants(log: EventLog): Variant[] {
  const groups = new Map<string, { path: string[]; caseIds: string[]; durations: number[] }>()
  for (const { id, events } of log.cases) {
    const path = events.map((e) => e.activity)
    const key = path.join('\u0000')
    let group = groups.get(key)
    if (!group) groups.set(key, (group = { path, caseIds: [], durations: [] }))
    group.caseIds.push(id)
    group.durations.push(events.at(-1)!.time - events[0].time)
  }
  return [...groups.values()]
    .map(({ path, caseIds, durations }) => ({
      path,
      caseIds,
      share: caseIds.length / log.cases.length,
      median: quantile(durations.sort((a, b) => a - b), 0.5),
    }))
    .sort((a, b) => b.caseIds.length - a.caseIds.length || a.path.length - b.path.length)
}

export function mapFor(log: EventLog, activityShare: number, pathShare: number) {
  const visible = project(log, topActivities(log, activityShare))
  return { log: visible, map: simplify(discover(visible), pathShare) }
}

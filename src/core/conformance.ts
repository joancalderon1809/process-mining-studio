import { END, START } from './discovery'
import type { Case, EventLog } from './log'

export type Move =
  | { kind: 'sync'; activity: string }
  | { kind: 'extra'; activity: string }
  | { kind: 'missing'; activity: string }

export interface Alignment {
  moves: Move[]
  cost: number
  fitness: number
}

/** Modelo de referencia: las transiciones permitidas, tomadas de una o más rutas correctas. */
export class Reference {
  readonly next = new Map<string, Set<string>>()
  readonly shortest: number

  constructor(paths: string[][]) {
    if (paths.length === 0) throw new Error('La referencia necesita al menos una ruta')
    for (const path of paths) {
      const steps = [START, ...path, END]
      for (let i = 1; i < steps.length; i++) {
        const targets = this.next.get(steps[i - 1]) ?? new Set()
        this.next.set(steps[i - 1], targets.add(steps[i]))
      }
    }
    this.shortest = this.align([]).cost
  }

  /**
   * Alineación óptima entre lo que pasó y lo permitido. Busca el camino más barato en el
   * producto (eventos leídos, estado del modelo) con costo 0 si coinciden y 1 por cada
   * paso de más o de menos. Con costos 0 y 1 basta una cola doble en vez de Dijkstra.
   */
  align(path: string[]): Alignment {
    type State = { read: number; at: string; cost: number; previous?: State; move?: Move }
    const queue: State[] = [{ read: 0, at: START, cost: 0 }]
    const done = new Set<string>()
    while (queue.length > 0) {
      const state = queue.shift()!
      const key = `${state.read}|${state.at}`
      if (done.has(key)) continue
      done.add(key)
      if (state.read === path.length && state.at === END) {
        const moves: Move[] = []
        for (let s: State | undefined = state; s?.move; s = s.previous) moves.unshift(s.move)
        const worst = path.length + (this.shortest ?? state.cost)
        return { moves, cost: state.cost, fitness: worst === 0 ? 1 : 1 - state.cost / worst }
      }
      const event = path[state.read]
      const step = (read: number, at: string, move?: Move) =>
        ({ read, at, cost: state.cost + (!move || move.kind === 'sync' ? 0 : 1), previous: move ? state : state.previous, move: move ?? state.move }) as State
      if (event !== undefined && state.at !== END) {
        queue.push(step(state.read + 1, state.at, { kind: 'extra', activity: event }))
      }
      for (const target of this.next.get(state.at) ?? []) {
        if (target === END) {
          if (state.read === path.length) queue.unshift(step(state.read, END))
        } else {
          queue.push(step(state.read, target, { kind: 'missing', activity: target }))
        }
      }
      if (event !== undefined && this.next.get(state.at)?.has(event)) {
        queue.unshift(step(state.read + 1, event, { kind: 'sync', activity: event }))
      }
    }
    throw new Error('La referencia no tiene una ruta completa')
  }
}

export interface ConformanceReport {
  fitness: number
  conforming: number
  deviations: { kind: 'extra' | 'missing'; activity: string; cases: string[] }[]
}

export function checkConformance(log: EventLog, reference: Reference): ConformanceReport {
  const cache = new Map<string, Alignment>()
  const found = new Map<string, { kind: 'extra' | 'missing'; activity: string; cases: Set<string> }>()
  let fitness = 0
  let conforming = 0
  for (const { id, events } of log.cases) {
    const path = events.map((e) => e.activity)
    const key = path.join('\u0000')
    let result = cache.get(key)
    if (!result) cache.set(key, (result = reference.align(path)))
    fitness += result.fitness
    if (result.cost === 0) conforming++
    for (const move of result.moves) {
      if (move.kind === 'sync') continue
      const name = `${move.kind}|${move.activity}`
      let item = found.get(name)
      if (!item) found.set(name, (item = { kind: move.kind, activity: move.activity, cases: new Set() }))
      item.cases.add(id)
    }
  }
  return {
    fitness: log.cases.length ? fitness / log.cases.length : 1,
    conforming,
    deviations: [...found.values()].map((d) => ({ ...d, cases: [...d.cases] })).sort((a, b) => b.cases.length - a.cases.length),
  }
}

/** Separación de funciones: casos en que la misma persona hizo las dos actividades. */
export function samePerson(log: EventLog, first: string, second: string): { case: Case; resource: string }[] {
  return log.cases.flatMap((c) => {
    const people = new Set(c.events.filter((e) => e.activity === first && e.resource).map((e) => e.resource))
    const match = c.events.find((e) => e.activity === second && people.has(e.resource))
    return match ? [{ case: c, resource: match.resource }] : []
  })
}

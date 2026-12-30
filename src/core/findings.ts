import { discover, END, quantile, START, variants, type Edge } from './discovery'
import type { EventLog } from './log'

export interface Wait extends Edge {
  /** Parte del tiempo total de todos los casos que se va en este paso. */
  share: number
}

export interface Summary {
  cases: number
  events: number
  median: number
  p90: number
  from: number
  to: number
  variantCount: number
  topVariantShare: number
  waits: Wait[]
  rework: { activity: string; cases: number; repeats: number; extraTime: number }[]
}

export function duration(events: { time: number }[]): number {
  return events.at(-1)!.time - events[0].time
}

export function summarize(log: EventLog): Summary {
  const durations = log.cases.map((c) => duration(c.events)).sort((a, b) => a - b)
  const total = durations.reduce((sum, d) => sum + d, 0)
  const groups = variants(log)
  const repeated = new Map<string, { cases: number; repeats: number; with: number[]; without: number[] }>()
  for (const activity of log.activities) {
    const item = { cases: 0, repeats: 0, with: [] as number[], without: [] as number[] }
    for (const c of log.cases) {
      const times = c.events.filter((e) => e.activity === activity).length
      if (times > 1) {
        item.cases++
        item.repeats += times - 1
        item.with.push(duration(c.events))
      } else if (times === 1) item.without.push(duration(c.events))
    }
    if (item.cases > 0) repeated.set(activity, item)
  }
  const middle = (values: number[]) => quantile(values.sort((a, b) => a - b), 0.5)
  const times = log.cases.flatMap((c) => [c.events[0].time, c.events.at(-1)!.time])
  return {
    cases: log.cases.length,
    events: log.cases.reduce((sum, c) => sum + c.events.length, 0),
    median: quantile(durations, 0.5),
    p90: quantile(durations, 0.9),
    from: times.reduce((a, b) => Math.min(a, b), Infinity),
    to: times.reduce((a, b) => Math.max(a, b), -Infinity),
    variantCount: groups.length,
    topVariantShare: groups[0]?.share ?? 0,
    waits: discover(log)
      .edges.filter((e) => e.from !== START && e.to !== END)
      .map((e) => ({ ...e, share: total ? e.total / total : 0 }))
      .sort((a, b) => b.total - a.total),
    rework: [...repeated]
      .map(([activity, r]) => ({
        activity,
        cases: r.cases,
        repeats: r.repeats,
        extraTime: r.without.length ? middle(r.with) - middle(r.without) : 0,
      }))
      .sort((a, b) => b.cases - a.cases),
  }
}

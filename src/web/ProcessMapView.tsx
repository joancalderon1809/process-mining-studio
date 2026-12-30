import { useEffect, useMemo, useRef, useState } from 'react'
import { edgeKey, END, START, type ProcessMap } from '../core/discovery'
import type { EventLog } from '../core/log'
import { cases, count, day, label, span } from './format'
import { arrange } from './layout'

export type Metric = 'frequency' | 'time'

interface Trip { key: string; start: number; end: number }

const heat = ['#7fa9b1', '#5c97a3', '#c98a3a', '#cf5f45', '#c2255c']

export function ProcessMapView({ log, map, metric, focus, onFocus }: { log: EventLog; map: ProcessMap; metric: Metric; focus: string | null; onFocus: (key: string | null) => void }) {
  const layout = useMemo(() => arrange(map), [map])
  const edges = useMemo(() => new Map(map.edges.map((e) => [edgeKey(e.from, e.to), e])), [map])
  const paths = useRef(new Map<string, SVGPathElement>())
  const canvas = useRef<HTMLCanvasElement>(null)
  const range = useMemo(() => {
    const times = log.cases.flatMap((c) => [c.events[0].time, c.events.at(-1)!.time])
    return { from: times.reduce((a, b) => Math.min(a, b), Infinity), to: times.reduce((a, b) => Math.max(a, b), -Infinity) }
  }, [log])
  const trips = useMemo(() => {
    const list: Trip[] = []
    for (const { events } of log.cases) {
      for (let i = 1; i < events.length; i++) {
        const key = edgeKey(events[i - 1].activity, events[i].activity)
        if (edges.has(key) && events[i].time > events[i - 1].time) list.push({ key, start: events[i - 1].time, end: events[i].time })
      }
    }
    return list
  }, [log, edges])

  const still = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const [playing, setPlaying] = useState(!still)
  const progress = useRef(0.25)
  const slider = useRef<HTMLInputElement>(null)
  const clock = useRef<HTMLOutputElement>(null)
  const [speed, setSpeed] = useState(1)

  useEffect(() => {
    // Muestras de cada curva: consultar getPointAtLength en cada cuadro sería lento.
    const samples = new Map<string, { x: number; y: number }[]>()
    for (const route of layout.routes) {
      const path = paths.current.get(route.key)
      if (!path) continue
      const length = path.getTotalLength()
      samples.set(route.key, Array.from({ length: 41 }, (_, i) => path.getPointAtLength((length * i) / 40)))
    }
    const context = canvas.current!.getContext('2d')!
    const ratio = Math.min(devicePixelRatio, 2)
    canvas.current!.width = layout.width * ratio
    canvas.current!.height = layout.height * ratio
    let frame = 0
    let last = performance.now()
    let drawn = -1
    const draw = (now: number) => {
      if (playing) progress.current = (progress.current + ((now - last) / 70_000) * speed) % 1
      last = now
      if (progress.current !== drawn) {
        drawn = progress.current
        const time = range.from + (range.to - range.from) * drawn
        if (slider.current) slider.current.value = String(drawn)
        if (clock.current) clock.current.textContent = day(time)
        context.setTransform(ratio, 0, 0, ratio, 0, 0)
        context.clearRect(0, 0, layout.width, layout.height)
        context.fillStyle = '#f0a500'
        context.strokeStyle = '#10292e'
        context.lineWidth = 1.2
        for (const trip of trips) {
          if (trip.start > time || trip.end < time) continue
          const line = samples.get(trip.key)
          if (!line) continue
          const position = ((time - trip.start) / (trip.end - trip.start)) * 40
          const i = Math.min(39, Math.floor(position))
          const rest = position - i
          context.beginPath()
          context.arc(line[i].x + (line[i + 1].x - line[i].x) * rest, line[i].y + (line[i + 1].y - line[i].y) * rest, 4.2, 0, 7)
          context.fill()
          context.stroke()
        }
      }
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [layout, trips, range, playing, speed])

  const highest = Math.max(...map.edges.map((e) => e.count))
  const slowest = Math.max(1, ...map.edges.map((e) => e.total))
  const style = (key: string) => {
    const edge = edges.get(key)!
    const inner = edge.from !== START && edge.to !== END
    if (metric === 'time') {
      const share = inner ? edge.total / slowest : 0
      return { color: heat[Math.min(4, Math.floor(share * 5))], width: 1.6 + share * 9, text: inner ? span(edge.median) : '' }
    }
    return { color: '#5c97a3', width: 1.6 + (edge.count / highest) * 9, text: count(edge.count) }
  }

  return (
    <div className="map">
      <div className="map-scroll" onClick={(e) => e.target === e.currentTarget && onFocus(null)}>
        <div className="map-stage" style={{ aspectRatio: `${layout.width} / ${layout.height}`, maxWidth: layout.width * 1.1, minWidth: Math.min(layout.width, 520) }}>
          <svg viewBox={`0 0 ${layout.width} ${layout.height}`} role="group" aria-label="Mapa del proceso">
            <defs>
              <marker id="tip" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="11" markerHeight="11" markerUnits="userSpaceOnUse" orient="auto">
                <path d="M0 0L8 4L0 8z" fill="context-stroke" />
              </marker>
            </defs>
            {layout.routes.map((route) => {
              const s = style(route.key)
              const dim = focus !== null && focus !== route.key
              return <path key={route.key} ref={(el) => void (el ? paths.current.set(route.key, el) : paths.current.delete(route.key))} d={route.d} fill="none" stroke={s.color} strokeWidth={s.width} strokeLinecap="butt" markerEnd="url(#tip)" opacity={dim ? 0.18 : 1} className="route" />
            })}
          </svg>
          <canvas ref={canvas} aria-hidden="true" />
          <svg viewBox={`0 0 ${layout.width} ${layout.height}`} className="over">
            {[...layout.boxes.values()].map((box) => {
              const node = map.nodes.find((n) => n.activity === box.id)
              return (
                <g key={box.id} transform={`translate(${box.x - box.width / 2} ${box.y - box.height / 2})`} className={node ? 'node' : 'node end'}>
                  <rect width={box.width} height={box.height} rx={node ? 7 : 15} />
                  <text x={box.width / 2} y={node ? 22 : 20} textAnchor="middle" className="name">{label(box.id)}</text>
                  {node && <text x={box.width / 2} y={39} textAnchor="middle" className="sub">{cases(node.cases)}</text>}
                </g>
              )
            })}
            {layout.routes.map((route) => {
              const { text } = style(route.key)
              if (!text) return null
              const edge = edges.get(route.key)!
              const width = text.length * 6.6 + 14
              return (
                <g key={route.key} transform={`translate(${route.labelX} ${route.labelY})`} className="tag" role="button" tabIndex={0} aria-pressed={focus === route.key}
                  aria-label={`De ${label(edge.from)} a ${label(edge.to)}: ${text}`} opacity={focus !== null && focus !== route.key ? 0.35 : 1}
                  onClick={() => onFocus(focus === route.key ? null : route.key)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onFocus(focus === route.key ? null : route.key) } }}>
                  <rect x={-width / 2} y={-10} width={width} height={20} rx={4} />
                  <text y={4} textAnchor="middle">{text}</text>
                </g>
              )
            })}
          </svg>
        </div>
      </div>
      <div className="player">
        <button className="play" onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pausar' : 'Reproducir'}>
          <svg viewBox="0 0 16 16" width="16" aria-hidden="true">{playing ? <path d="M3 2h4v12H3zM9 2h4v12H9z" /> : <path d="M3 1l11 7-11 7z" />}</svg>
        </button>
        <input ref={slider} type="range" min="0" max="0.9999" step="0.0001" defaultValue="0.25" aria-label="Momento del registro" onInput={(e) => (progress.current = Number(e.currentTarget.value))} />
        <output ref={clock} />
        <label className="speed">Velocidad
          <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}><option value="0.5">0,5×</option><option value="1">1×</option><option value="3">3×</option></select>
        </label>
      </div>
    </div>
  )
}

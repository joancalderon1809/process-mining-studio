import { useMemo, useState } from 'react'
import { mapFor } from '../core/discovery'
import type { EventLog } from '../core/log'
import { SAMPLES } from '../core/samples'
import { ImportDialog } from './ImportDialog'
import { Cases, Conformance, Findings, Routes } from './Panels'
import { ProcessMapView, type Metric } from './ProcessMapView'

const TABS = [['findings', 'Hallazgos'], ['routes', 'Rutas'], ['rules', 'Reglas'], ['cases', 'Casos']] as const

export function App() {
  const [source, setSource] = useState<{ id: string; name: string; log: EventLog }>(() => ({ id: 'compras', name: SAMPLES[0].name, log: SAMPLES[0].build() }))
  const [own, setOwn] = useState<{ id: string; name: string; log: EventLog } | null>(null)
  const [activityShare, setActivityShare] = useState(1)
  const [pathShare, setPathShare] = useState(0.55)
  const [metric, setMetric] = useState<Metric>('time')
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('findings')
  const [focus, setFocus] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const { log, map } = useMemo(() => mapFor(source.log, activityShare, pathShare), [source, activityShare, pathShare])
  const visibleFocus = focus !== null && map.edges.some((e) => `${e.from}\u0000${e.to}` === focus) ? focus : null
  const open = (next: { id: string; name: string; log: EventLog }) => { setSource(next); setFocus(null); setActivityShare(1); setPathShare(0.55) }
  const choose = (id: string) => {
    const sample = SAMPLES.find((s) => s.id === id)
    if (sample) open({ id, name: sample.name, log: sample.build() })
    else if (own) open(own)
  }
  return (
    <div className="app">
      <header>
        <h1>Process Mining Studio</h1>
        <label className="source"><span>Registro</span>
          <select value={source.id} onChange={(e) => choose(e.target.value)}>
            {SAMPLES.map((s) => <option key={s.id} value={s.id}>{s.name} (ejemplo)</option>)}
            {own && <option value="own">{own.name}</option>}
          </select>
        </label>
        <button className="button main" onClick={() => setImporting(true)}>Abrir tu registro</button>
      </header>
      <main>
        <div className="controls">
          <div className="switch" role="group" aria-label="Qué muestra el mapa">
            <button aria-pressed={metric === 'time'} onClick={() => setMetric('time')}>Tiempo</button>
            <button aria-pressed={metric === 'frequency'} onClick={() => setMetric('frequency')}>Frecuencia</button>
          </div>
          <label>Actividades<input type="range" min="0.2" max="1" step="0.05" value={activityShare} onChange={(e) => setActivityShare(Number(e.target.value))} /></label>
          <label>Caminos<input type="range" min="0" max="1" step="0.05" value={pathShare} onChange={(e) => setPathShare(Number(e.target.value))} /></label>
        </div>
        <ProcessMapView log={log} map={map} metric={metric} focus={visibleFocus} onFocus={setFocus} />
      </main>
      <aside>
        <div className="tabs" role="tablist">
          {TABS.map(([id, name]) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{name}</button>)}
        </div>
        <div className="panel" role="tabpanel" key={source.name + tab}>
          {tab === 'findings' && <Findings log={source.log} focus={visibleFocus} onFocus={(key) => { setFocus(key); if (key) setPathShare(1), setActivityShare(1) }} />}
          {tab === 'routes' && <Routes log={source.log} />}
          {tab === 'rules' && <Conformance log={source.log} />}
          {tab === 'cases' && <Cases log={source.log} />}
        </div>
      </aside>
      {importing && <ImportDialog onClose={() => setImporting(false)} onLoad={(name, log) => { const next = { id: 'own', name, log }; setOwn(next); open(next) }} />}
    </div>
  )
}

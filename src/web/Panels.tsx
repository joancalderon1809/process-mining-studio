import { useMemo, useState } from 'react'
import { checkConformance, Reference, samePerson, type Move } from '../core/conformance'
import { edgeKey, variants, type Variant } from '../core/discovery'
import { duration, summarize } from '../core/findings'
import type { EventLog } from '../core/log'
import { cases, count, day, moment, percent, span } from './format'

export function Findings({ log, focus, onFocus }: { log: EventLog; focus: string | null; onFocus: (key: string | null) => void }) {
  const s = useMemo(() => summarize(log), [log])
  const [worst] = s.waits
  return (
    <>
      <h2>{worst && worst.share > 0.15 ? `El ${percent(worst.share)} del tiempo se va entre “${worst.from}” y “${worst.to}”` : 'Las esperas están repartidas en varios pasos'}</h2>
      <p>La mitad de los casos termina en menos de {span(s.median)}; uno de cada diez pasa de {span(s.p90)}. Son {cases(s.cases)} entre el {day(s.from)} y el {day(s.to)}, con {count(s.variantCount)} rutas distintas.</p>
      <h3>Dónde se va el tiempo</h3>
      <ul className="bars">
        {s.waits.slice(0, 6).map((w) => {
          const key = edgeKey(w.from, w.to)
          return (
            <li key={key}>
              <button aria-pressed={focus === key} onClick={() => onFocus(focus === key ? null : key)}>
                <span>{w.from} <i>a</i> {w.to}</span><b>{percent(w.share)}</b>
                <span className="bar" style={{ width: `${(w.share / s.waits[0].share) * 100}%` }} />
                <small>{span(w.median)} de mediana, {cases(w.cases)}</small>
              </button>
            </li>
          )
        })}
      </ul>
      <h3>Trabajo repetido</h3>
      {s.rework.length === 0 ? <p>Ninguna actividad se repite dentro de un mismo caso.</p> : (
        <ul className="plain">
          {s.rework.slice(0, 5).map((r) => (
            <li key={r.activity}><b>{r.activity}</b> se repite en {cases(r.cases)}.{r.extraTime > 0 && ` Esos casos tardan ${span(r.extraTime)} más.`}</li>
          ))}
        </ul>
      )}
      <p className="note">El tiempo entre dos registros incluye la espera y el trabajo: el registro solo dice cuándo terminó cada paso.</p>
    </>
  )
}

function Path({ path }: { path: string[] }) {
  return <ol className="path">{path.map((activity, i) => <li key={i}>{activity}</li>)}</ol>
}

export function Routes({ log }: { log: EventLog }) {
  const all = useMemo(() => variants(log), [log])
  const [shown, setShown] = useState(8)
  let sum = 0
  const covering = all.findIndex((v) => (sum += v.share) >= 0.8) + 1
  return (
    <>
      <h2>{covering === 1 ? 'Una ruta explica' : `${covering} rutas explican`} el 80 % de los casos</h2>
      <p>En total hay {count(all.length)} maneras distintas de recorrer el proceso.</p>
      <ul className="variants">
        {all.slice(0, shown).map((v, i) => (
          <li key={i}>
            <div className="variant-head"><b>{percent(v.share)}</b><span>{cases(v.caseIds.length)}</span><span>{span(v.median)}</span></div>
            <Path path={v.path} />
          </li>
        ))}
      </ul>
      {shown < all.length && <button className="button" onClick={() => setShown(shown + 12)}>Ver más rutas</button>}
    </>
  )
}

const MOVE = { sync: 'Correcto', extra: 'Sobra', missing: 'Falta' }

export function Conformance({ log }: { log: EventLog }) {
  const all = useMemo(() => variants(log), [log])
  const [chosen, setChosen] = useState<Set<number>>(new Set([0]))
  const [first, setFirst] = useState(log.activities[0])
  const [second, setSecond] = useState(log.activities.find((a) => /aprob/i.test(a)) ?? log.activities[1] ?? log.activities[0])
  const reference = useMemo(() => new Reference([...chosen].map((i) => all[i].path)), [chosen, all])
  const report = useMemo(() => checkConformance(log, reference), [log, reference])
  const conflicts = useMemo(() => samePerson(log, first, second), [log, first, second])
  const example = report.deviations[0] && log.cases.find((c) => c.id === report.deviations[0].cases[0])
  const toggle = (i: number) => {
    const next = new Set(chosen)
    if (!next.delete(i)) next.add(i)
    if (next.size > 0) setChosen(next)
  }
  const hasPeople = log.cases.some((c) => c.events.some((e) => e.resource))
  return (
    <>
      <h2>{percent(report.conforming / log.cases.length)} de los casos siguió las reglas</h2>
      <p>Marca las rutas que consideras correctas. El resto se compara con ellas paso a paso.</p>
      <ul className="choices">
        {all.slice(0, 6).map((v: Variant, i) => (
          <li key={i}><label><input type="checkbox" checked={chosen.has(i)} onChange={() => toggle(i)} /><span><b>{percent(v.share)}</b> {v.path.join(', ')}</span></label></li>
        ))}
      </ul>
      <p>Ajuste promedio: <b>{percent(report.fitness)}</b></p>
      {report.deviations.length > 0 && <h3>Desvíos</h3>}
      <ul className="plain">
        {report.deviations.slice(0, 8).map((d) => (
          <li key={d.kind + d.activity}><mark className={d.kind}>{MOVE[d.kind]}</mark> <b>{d.activity}</b> en {cases(d.cases.length)}</li>
        ))}
      </ul>
      {example && <><h3>Ejemplo: {example.id}</h3><Moves moves={reference.align(example.events.map((e) => e.activity)).moves} /></>}
      {hasPeople && (
        <>
          <h3>Separación de funciones</h3>
          <p>Dos pasos que no debería hacer la misma persona:</p>
          <div className="pair">
            {([[first, setFirst, 'Primer paso'], [second, setSecond, 'Segundo paso']] as const).map(([value, set, name]) => (
              <select key={name} aria-label={name} value={value} onChange={(e) => set(e.target.value)}>{log.activities.map((a) => <option key={a}>{a}</option>)}</select>
            ))}
          </div>
          {first === second ? <p>Elige dos pasos distintos.</p> : conflicts.length === 0 ? <p>Ningún caso incumple esta regla.</p> : (
            <p><b>{cases(conflicts.length)}</b> donde la misma persona hizo ambos: {conflicts.slice(0, 5).map((c) => `${c.case.id} (${c.resource})`).join(', ')}{conflicts.length > 5 && ' y otros'}.</p>
          )}
        </>
      )}
    </>
  )
}

function Moves({ moves }: { moves: Move[] }) {
  return <ol className="moves">{moves.map((m, i) => <li key={i} className={m.kind}><span>{m.activity}</span>{m.kind !== 'sync' && <small>{MOVE[m.kind]}</small>}</li>)}</ol>
}

export function Cases({ log }: { log: EventLog }) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const list = useMemo(() => [...log.cases].sort((a, b) => duration(b.events) - duration(a.events)), [log])
  const found = list.filter((c) => c.id.toLowerCase().includes(query.trim().toLowerCase()))
  return (
    <>
      <h2>Los casos más lentos</h2>
      <input type="search" placeholder="Buscar un caso" aria-label="Buscar un caso" value={query} onChange={(e) => setQuery(e.target.value)} />
      <ul className="cases">
        {found.slice(0, 40).map((c) => (
          <li key={c.id}>
            <button aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}><b>{c.id}</b><span>{c.events.length} pasos</span><span>{span(duration(c.events))}</span></button>
            {open === c.id && (
              <ol className="timeline">
                {c.events.map((e, i) => (
                  <li key={i}>{i > 0 && <small>{span(e.time - c.events[i - 1].time)} después</small>}<b>{e.activity}</b><span>{moment(e.time)}{e.resource && `, ${e.resource}`}</span></li>
                ))}
              </ol>
            )}
          </li>
        ))}
      </ul>
      {found.length === 0 && <p>No hay casos con ese número.</p>}
    </>
  )
}

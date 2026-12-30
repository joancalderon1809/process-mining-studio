import { describe, expect, test } from 'vitest'
import { checkConformance, Reference, samePerson } from '../src/core/conformance'
import { guessColumns, parseCsv } from '../src/core/csv'
import { discover, END, mapFor, quantile, simplify, START, topActivities, variants } from '../src/core/discovery'
import { summarize } from '../src/core/findings'
import { buildLog, parseTime, project, readLog } from '../src/core/log'
import { purchases, support } from '../src/core/samples'

/** Cada letra es una actividad y cada paso tarda una hora. */
const logOf = (...paths: string[]) =>
  buildLog(paths.flatMap((path, c) => [...path].map((activity, i) => ({ caseId: `c${c}`, activity, time: (c * 100 + i) * 3_600_000 }))))

describe('lectura', () => {
  test('separa celdas con comillas, comas y saltos de línea', () => {
    expect(parseCsv('a,b\r\n"uno, dos","dice ""hola""\nadiós"\r\n')).toEqual([['a', 'b'], ['uno, dos', 'dice "hola"\nadiós']])
  })
  test('detecta punto y coma, como exporta Excel en español', () => {
    expect(parseCsv('\uFEFFcaso;actividad\n1;Pagar')).toEqual([['caso', 'actividad'], ['1', 'Pagar']])
  })
  test('reconoce las columnas por su nombre', () => {
    expect(guessColumns(['Usuario', 'Fecha', 'Actividad', 'Caso'])).toEqual({ caseId: 3, activity: 2, time: 1, resource: 0 })
    expect(guessColumns(['case:concept:name', 'concept:name', 'time:timestamp', 'org:resource'])).toEqual({ caseId: 0, activity: 1, time: 2, resource: 3 })
  })
  test('lee fechas ISO, locales y con zona horaria', () => {
    const expected = Date.UTC(2026, 2, 1, 8, 30)
    expect(parseTime('2026-03-01 08:30')).toBe(expected)
    expect(parseTime('01/03/2026 08:30')).toBe(expected)
    expect(parseTime('2026-03-01T03:30:00-05:00')).toBe(expected)
  })
  test('rechaza fechas que no existen', () => {
    for (const text of ['31/02/2026', '2026-13-01', '2026-01-01 25:00', 'ayer', '']) expect(parseTime(text)).toBeNull()
  })
  test('informa cada fila que no pudo usar', () => {
    const { log, rejected } = readLog(parseCsv('caso,actividad,fecha\n1,A,2026-01-01\n,B,2026-01-01\n1,B,mal'), { caseId: 0, activity: 1, time: 2, resource: null })
    expect(log.cases).toHaveLength(1)
    expect(rejected.map((r) => r.line)).toEqual([3, 4])
  })
  test('ordena por hora y respeta el archivo si hay empate', () => {
    const log = buildLog([
      { caseId: 'x', activity: 'C', time: 5 },
      { caseId: 'x', activity: 'A', time: 1 },
      { caseId: 'x', activity: 'B', time: 1 },
    ])
    expect(log.cases[0].events.map((e) => e.activity)).toEqual(['A', 'B', 'C'])
  })
})

describe('descubrimiento', () => {
  test('cuenta transiciones, casos y tiempos', () => {
    const map = discover(logOf('AB', 'AB', 'ABAB'))
    const ab = map.edges.find((e) => e.from === 'A' && e.to === 'B')!
    expect(ab).toMatchObject({ count: 4, cases: 3, median: 3_600_000, total: 4 * 3_600_000 })
    expect(map.edges.find((e) => e.from === START)).toMatchObject({ to: 'A', count: 3 })
    expect(map.edges.find((e) => e.to === END)).toMatchObject({ from: 'B', count: 3 })
  })
  test('lo que entra a cada actividad es igual a lo que sale', () => {
    const map = discover(purchases(200))
    for (const { activity, count } of map.nodes) {
      const sum = (side: 'from' | 'to') => map.edges.filter((e) => e[side] === activity).reduce((s, e) => s + e.count, 0)
      expect([sum('to'), sum('from')]).toEqual([count, count])
    }
  })
  test('al simplificar, toda actividad sigue conectada con el inicio y el final', () => {
    for (const log of [purchases(), support(), logOf('ABC', 'ACB', 'BCA')]) {
      const map = simplify(discover(log), 0)
      const reach = (root: string, near: 'from' | 'to', far: 'from' | 'to') => {
        const seen = new Set([root])
        for (let grew = true; grew; ) {
          grew = false
          for (const e of map.edges) if (seen.has(e[near]) && !seen.has(e[far])) seen.add(e[far]), (grew = true)
        }
        return seen
      }
      for (const { activity } of map.nodes) {
        expect(reach(START, 'from', 'to').has(activity)).toBe(true)
        expect(reach(END, 'to', 'from').has(activity)).toBe(true)
      }
    }
  })
  test('con el máximo detalle no se pierde ningún camino', () => {
    const map = discover(support())
    expect(simplify(map, 1).edges).toHaveLength(map.edges.length)
  })
  test('ocultar una actividad une sus vecinas', () => {
    const log = project(logOf('AXB'), new Set(['A', 'B']))
    expect(discover(log).edges.find((e) => e.from === 'A' && e.to === 'B')!.total).toBe(2 * 3_600_000)
  })
  test('siempre queda al menos una actividad', () => {
    expect(topActivities(logOf('AB', 'A'), 0)).toEqual(new Set(['A']))
    expect(mapFor(logOf('AB'), 0, 0).map.nodes).toHaveLength(1)
  })
  test('agrupa variantes de la más común a la más rara', () => {
    const [first, second] = variants(logOf('ABC', 'AC', 'ABC'))
    expect(first).toMatchObject({ path: ['A', 'B', 'C'], share: 2 / 3 })
    expect(second.caseIds).toEqual(['c1'])
  })
  test('calcula cuantiles con interpolación', () => {
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5)
    expect(quantile([], 0.5)).toBe(0)
  })
})

describe('conformidad', () => {
  const reference = new Reference([['A', 'B', 'C']])
  const moves = (path: string) => reference.align([...path]).moves.filter((m) => m.kind !== 'sync').map((m) => `${m.kind} ${m.activity}`)
  test('una ruta correcta no tiene desvíos', () => {
    expect(reference.align(['A', 'B', 'C'])).toMatchObject({ cost: 0, fitness: 1 })
  })
  test('distingue un paso que falta de uno que sobra', () => {
    expect(moves('AC')).toEqual(['missing B'])
    expect(moves('AXBC')).toEqual(['extra X'])
    expect(moves('ABBC')).toEqual(['extra B'])
  })
  test('una ruta sin nada en común tiene el ajuste mínimo', () => {
    expect(reference.align(['X', 'Y'])).toMatchObject({ cost: 5, fitness: 0 })
    expect(reference.align([]).fitness).toBe(0)
  })
  test('un cambio de orden cuesta dos movimientos', () => {
    expect(reference.align(['A', 'C', 'B']).cost).toBe(2)
  })
  test('acepta varias rutas y elige la más cercana', () => {
    const two = new Reference([['A', 'B', 'C'], ['A', 'D', 'C']])
    expect(two.align(['A', 'D', 'C']).cost).toBe(0)
    expect(two.align(['A', 'C']).cost).toBe(1)
  })
  test('el costo coincide con una búsqueda exhaustiva', () => {
    // Para una sola ruta, el costo mínimo es |a| + |b| - 2 · (subsecuencia común más larga).
    const common = (a: string, b: string): number =>
      !a || !b ? 0 : a[0] === b[0] ? 1 + common(a.slice(1), b.slice(1)) : Math.max(common(a.slice(1), b), common(a, b.slice(1)))
    const alphabet = 'ABCD'
    for (let n = 0; n < 4 ** 4; n++) {
      const path = [0, 1, 2, 3].map((i) => alphabet[Math.floor(n / 4 ** i) % 4]).join('')
      expect(reference.align([...path]).cost, path).toBe(path.length + 3 - 2 * common(path, 'ABC'))
    }
  })
  test('resume los desvíos de todo el registro', () => {
    const report = checkConformance(logOf('ABC', 'AC', 'AC'), reference)
    expect(report.conforming).toBe(1)
    expect(report.deviations).toEqual([{ kind: 'missing', activity: 'B', cases: ['c1', 'c2'] }])
  })
  test('encuentra a quien pide y aprueba lo mismo', () => {
    const found = samePerson(purchases(), 'Crear solicitud', 'Aprobar solicitud')
    expect(found.length).toBeGreaterThan(0)
    for (const { case: c, resource } of found) {
      expect(c.events.filter((e) => e.resource === resource).map((e) => e.activity)).toEqual(expect.arrayContaining(['Crear solicitud', 'Aprobar solicitud']))
    }
  })
})

describe('hallazgos', () => {
  test('las esperas suman la duración total de los casos', () => {
    const summary = summarize(purchases())
    expect(summary.waits.reduce((s, w) => s + w.share, 0)).toBeCloseTo(1, 10)
  })
  test('mide el retrabajo', () => {
    expect(summarize(logOf('ABAB', 'AB')).rework.find((r) => r.activity === 'A')).toEqual({ activity: 'A', cases: 1, repeats: 1, extraTime: 2 * 3_600_000 })
  })
  test('el ejemplo es igual en cada visita', () => {
    expect(purchases()).toEqual(purchases())
  })
})

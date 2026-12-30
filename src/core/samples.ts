import { buildLog, type EventLog } from './log'

/** Generador con semilla (mulberry32): los ejemplos son iguales en cada visita y en las pruebas. */
export function random(seed: number) {
  let state = seed
  const next = () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    chance: (p: number) => next() < p,
    pick: <T>(items: T[]) => items[Math.floor(next() * items.length)],
    /** Espera con cola larga: casi siempre cerca de la mediana, a veces mucho más. */
    wait: (medianHours: number, spread = 0.6) => {
      const normal = Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next())
      return medianHours * Math.exp(spread * normal) * 3_600_000
    },
  }
}

export function purchases(caseCount = 520): EventLog {
  const r = random(18)
  const rows: { caseId: string; activity: string; time: number; resource: string }[] = []
  let arrival = Date.UTC(2026, 6, 1, 8)
  for (let i = 0; i < caseCount; i++) {
    arrival += r.wait(4.5, 0.8)
    let time = arrival
    const caseId = `OC-${1001 + i}`
    const add = (activity: string, resource: string, hours = 0) => {
      time += hours ? r.wait(hours) : 0
      rows.push({ caseId, activity, time: Math.round(time / 60_000) * 60_000, resource })
    }
    const requester = r.pick(['Ana', 'Bruno', 'Carla', 'Diego', 'Elena'])
    add('Crear solicitud', requester)
    if (r.chance(0.24)) {
      add('Devolver solicitud', 'Marta', 9)
      add('Corregir solicitud', requester, 20)
      if (r.chance(0.2)) {
        add('Devolver solicitud', 'Marta', 9)
        add('Corregir solicitud', requester, 20)
      }
    }
    const large = r.chance(0.38)
    add('Aprobar solicitud', !large && r.chance(0.05) ? requester : 'Marta', 11)
    if (large) add('Aprobar en gerencia', 'Raúl', 74)
    add('Emitir orden', r.pick(['Sofía', 'Tomás']), 6)
    const early = r.chance(0.07)
    if (early) add('Pagar factura', 'Nora', 30)
    add('Recibir mercadería', r.pick(['Luis', 'Paola']), 60)
    add('Registrar factura', r.pick(['Nora', 'Víctor']), 14)
    if (r.chance(0.16)) add('Resolver diferencia', 'Víctor', 52)
    if (!early) add('Pagar factura', 'Nora', 40)
  }
  return buildLog(rows)
}

export function support(caseCount = 420): EventLog {
  const r = random(9)
  const rows: { caseId: string; activity: string; time: number; resource: string }[] = []
  let arrival = Date.UTC(2026, 8, 1, 8)
  for (let i = 0; i < caseCount; i++) {
    arrival += r.wait(1.8, 0.8)
    let time = arrival
    const add = (activity: string, resource: string, hours = 0) => {
      time += hours ? r.wait(hours, 0.8) : 0
      rows.push({ caseId: `TK-${5001 + i}`, activity, time: Math.round(time / 60_000) * 60_000, resource })
    }
    const agent = r.pick(['Inés', 'Jorge', 'Kiara'])
    add('Registrar ticket', 'Portal')
    add('Clasificar', agent, 0.6)
    if (r.chance(0.3)) {
      add('Pedir información', agent, 0.8)
      add('Recibir respuesta', 'Cliente', 19)
    }
    if (r.chance(0.34)) {
      add('Escalar a segundo nivel', agent, 2.5)
      add('Diagnosticar', r.pick(['Mario', 'Olga']), 15)
      if (r.chance(0.25)) add('Consultar al proveedor', 'Olga', 5), add('Diagnosticar', 'Olga', 44)
    }
    add('Resolver', agent, 3)
    if (r.chance(0.13)) {
      add('Reabrir', 'Cliente', 12)
      add('Resolver', agent, 6)
    }
    add('Cerrar', 'Portal', 24)
  }
  return buildLog(rows)
}

export const SAMPLES = [
  { id: 'compras', name: 'Compras de una empresa', build: purchases },
  { id: 'soporte', name: 'Mesa de ayuda', build: support },
] as const


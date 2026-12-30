import { END, START } from '../core/discovery'

const number = new Intl.NumberFormat('es-PE')

export const count = (n: number) => number.format(n)
export const percent = (share: number) => (share > 0 && share < 0.01 ? '<1 %' : `${Math.round(share * 100)} %`)
export const cases = (n: number) => `${count(n)} ${n === 1 ? 'caso' : 'casos'}`

export function span(ms: number): string {
  const minutes = ms / 60_000
  const show = (value: number, unit: string) => `${value < 10 ? (Math.round(value * 10) / 10).toString().replace('.', ',') : Math.round(value)} ${unit}`
  if (minutes < 60) return show(Math.round(minutes), 'min')
  if (minutes < 48 * 60) return show(minutes / 60, 'h')
  return show(minutes / 1440, 'días')
}

const short = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const full = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' })
export const day = (time: number) => short.format(time)
export const moment = (time: number) => full.format(time)

export const label = (activity: string) => (activity === START ? 'Inicio' : activity === END ? 'Fin' : activity)

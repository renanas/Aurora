// Feriados do Brasil, calculados (não dependem de internet nem de lista por ano).
// Só os nacionais e os pontos facultativos que costumam parar a cidade. Municipais e estaduais mudam de
// lugar para lugar: a psicóloga marca o dia como "não vou atender" tocando na data.

import { addDays, toDateString } from '../../shared/lib/dates'

/** Mês (1–12) e dia dos feriados de data fixa. */
const FIXED_HOLIDAYS: ReadonlyArray<[month: number, day: number, name: string]> = [
  [1, 1, 'Ano-Novo'],
  [4, 21, 'Tiradentes'],
  [5, 1, 'Dia do Trabalho'],
  [9, 7, 'Independência'],
  [10, 12, 'N. Sra. Aparecida'],
  [11, 2, 'Finados'],
  [11, 15, 'Proclamação da República'],
  [11, 20, 'Consciência Negra'],
  [12, 25, 'Natal'],
]

/** Dias contados a partir da Páscoa. */
const EASTER_HOLIDAYS: ReadonlyArray<[offsetDays: number, name: string]> = [
  [-48, 'Carnaval (facultativo)'],
  [-47, 'Carnaval (facultativo)'],
  [-2, 'Sexta-feira Santa'],
  [60, 'Corpus Christi (facultativo)'],
]

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher, calendário gregoriano). */
export function easterSunday(year: number): Date {
  const goldenIndex = year % 19
  const century = Math.floor(year / 100)
  const yearOfCentury = year % 100
  const moonCorrection = Math.floor((century - Math.floor((century + 8) / 25) + 1) / 3)
  const epact = (19 * goldenIndex + century - Math.floor(century / 4) - moonCorrection + 15) % 30
  const daysToSunday = (32 + 2 * (century % 4) + 2 * Math.floor(yearOfCentury / 4) - epact - (yearOfCentury % 4)) % 7
  const lateCorrection = Math.floor((goldenIndex + 11 * epact + 22 * daysToSunday) / 451)
  const monthAndDay = epact + daysToSunday - 7 * lateCorrection + 114
  return new Date(year, Math.floor(monthAndDay / 31) - 1, (monthAndDay % 31) + 1)
}

/** Nome do feriado do dia, ou null. */
export function holidayName(date: Date): string | null {
  const fixed = FIXED_HOLIDAYS.find(([month, day]) => month === date.getMonth() + 1 && day === date.getDate())
  if (fixed) return fixed[2]
  const easter = easterSunday(date.getFullYear())
  const dateString = toDateString(date)
  const movable = EASTER_HOLIDAYS.find(([offsetDays]) => toDateString(addDays(easter, offsetDays)) === dateString)
  return movable ? movable[1] : null
}

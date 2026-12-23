import { describe, expect, it } from 'vitest'
import { toDateString } from '../../shared/lib/dates'
import { easterSunday, holidayName } from './holidays'

describe('easterSunday', () => {
  it.each([
    [2024, '2024-03-31'],
    [2025, '2025-04-20'],
    [2026, '2026-04-05'],
    [2027, '2027-03-28'],
    [2038, '2038-04-25'],
  ])('Páscoa de %i', (year, expected) => {
    expect(toDateString(easterSunday(year))).toBe(expected)
  })
})

describe('holidayName', () => {
  it('reconhece os de data fixa', () => {
    expect(holidayName(new Date(2026, 11, 25))).toBe('Natal')
    expect(holidayName(new Date(2027, 0, 1))).toBe('Ano-Novo')
    expect(holidayName(new Date(2027, 10, 20))).toBe('Consciência Negra')
  })

  it('reconhece os que mudam com a Páscoa', () => {
    expect(holidayName(new Date(2027, 1, 8))).toBe('Carnaval (facultativo)')
    expect(holidayName(new Date(2027, 1, 9))).toBe('Carnaval (facultativo)')
    expect(holidayName(new Date(2027, 2, 26))).toBe('Sexta-feira Santa')
    expect(holidayName(new Date(2027, 4, 27))).toBe('Corpus Christi (facultativo)')
  })

  it('dia comum não é feriado', () => {
    expect(holidayName(new Date(2026, 11, 23))).toBeNull()
  })
})

import { describe, expect, it } from 'vitest'
import { dropTarget, type ColumnBox } from './dragMove'

// Grade começando às 08:00, 64px por hora, colunas de 100px a partir de x = 50, topo em y = 200.
const columns: ColumnBox[] = ['2026-12-14', '2026-12-15', '2026-12-16'].map((date, index) => ({
  date,
  left: 50 + index * 100,
  right: 150 + index * 100,
  top: 200,
}))
const base = { columns, hourPx: 64, startHour: 8, grabOffsetMinutes: 0, durationMinutes: 50 }

describe('dropTarget', () => {
  it('cai no dia sob o dedo e no horário arredondado de 15 em 15 minutos', () => {
    // 10px abaixo das 10:00 são ~9 min: 10:09 arredonda para 10:15; 5px (~5 min) fica em 10:00
    expect(dropTarget({ ...base, pointerX: 160, pointerY: 200 + 128 + 10 })).toEqual({
      date: '2026-12-15',
      startMinutes: 10 * 60 + 15,
    })
    expect(dropTarget({ ...base, pointerX: 160, pointerY: 200 + 128 + 5 })).toEqual({
      date: '2026-12-15',
      startMinutes: 10 * 60,
    })
  })

  it('desconta o ponto em que o bloco foi pego', () => {
    // pegou o bloco 30 min abaixo do início: o dedo às 11:00 põe o início às 10:30
    expect(dropTarget({ ...base, grabOffsetMinutes: 30, pointerX: 60, pointerY: 200 + 3 * 64 })).toEqual({
      date: '2026-12-14',
      startMinutes: 10 * 60 + 30,
    })
  })

  it('fora da grade na horizontal fica na coluna mais próxima', () => {
    expect(dropTarget({ ...base, pointerX: 10, pointerY: 200 })?.date).toBe('2026-12-14')
    expect(dropTarget({ ...base, pointerX: 900, pointerY: 200 })?.date).toBe('2026-12-16')
  })

  it('não passa da meia-noite nem antes de 00:00', () => {
    expect(dropTarget({ ...base, pointerX: 60, pointerY: 200 + 20 * 64 })?.startMinutes).toBe(23 * 60)
    expect(dropTarget({ ...base, pointerX: 60, pointerY: -2000 })?.startMinutes).toBe(0)
  })

  it('sem colunas não há destino', () => {
    expect(dropTarget({ ...base, columns: [], pointerX: 0, pointerY: 0 })).toBeNull()
  })
})

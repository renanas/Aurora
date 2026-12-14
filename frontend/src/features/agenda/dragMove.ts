// Arrastar um bloco da agenda para outro dia/horário: a conta de onde ele cai.

export interface ColumnBox {
  /** Dia da coluna, "2026-12-17". */
  date: string
  left: number
  right: number
  top: number
}

export interface DropInput {
  pointerX: number
  pointerY: number
  columns: ColumnBox[]
  hourPx: number
  /** Hora que a grade mostra no topo. */
  startHour: number
  /** Minutos entre o início do bloco e o ponto em que ele foi pego (para o bloco não "pular"). */
  grabOffsetMinutes: number
  durationMinutes: number
  stepMinutes?: number
}

export interface DropTarget {
  date: string
  startMinutes: number
}

/**
 * Onde o bloco cai. Fora das colunas na horizontal, fica na mais próxima. O início é arredondado
 * de 15 em 15 minutos e o bloco inteiro tem de caber no dia (00:00 até 24:00).
 */
export function dropTarget(input: DropInput): DropTarget | null {
  const { columns } = input
  if (columns.length === 0) return null
  const step = input.stepMinutes ?? 15

  let column = columns.find((box) => input.pointerX >= box.left && input.pointerX < box.right)
  if (!column) {
    column = input.pointerX < columns[0].left ? columns[0] : columns[columns.length - 1]
  }

  const pointerMinutes = input.startHour * 60 + ((input.pointerY - column.top) / input.hourPx) * 60
  const rawStart = pointerMinutes - input.grabOffsetMinutes
  const snapped = Math.round(rawStart / step) * step
  const latestStart = 24 * 60 - input.durationMinutes
  const startMinutes = Math.min(Math.max(snapped, 0), Math.floor(latestStart / step) * step)
  return { date: column.date, startMinutes }
}

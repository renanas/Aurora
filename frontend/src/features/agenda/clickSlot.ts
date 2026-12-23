/**
 * Toque em espaço vazio da agenda -> horário de início da nova sessão.
 * offsetPx: distância do topo da coluna do dia; startHour: hora que a grade mostra no topo.
 * O resultado é arredondado para baixo, de 15 em 15 minutos, e fica entre 00:00 e 23:45.
 */
export function minutesFromOffset(offsetPx: number, hourPx: number, startHour: number, stepMinutes = 15): number {
  const raw = startHour * 60 + (offsetPx / hourPx) * 60
  const snapped = Math.floor(raw / stepMinutes) * stepMinutes
  return Math.min(Math.max(snapped, 0), 24 * 60 - stepMinutes)
}

/** Início para um bloco desta duração caber no dia (até 23:59): perto da meia-noite, começa mais cedo. */
export function startThatFits(startMinutes: number, durationMinutes: number, stepMinutes = 15): number {
  const latestStart = 23 * 60 + 59 - durationMinutes
  return startMinutes <= latestStart ? startMinutes : Math.max(0, Math.floor(latestStart / stepMinutes) * stepMinutes)
}

/** 570 -> "09:30" */
export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const remainingMinutes = minutes % 60
  return `${String(hours).padStart(2, '0')}:${String(remainingMinutes).padStart(2, '0')}`
}

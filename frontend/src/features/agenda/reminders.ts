// Lembrete de sessão: avisa 15 minutos antes. Se a sessão vem logo depois de outra (a anterior
// termina a menos de 15 minutos do início dela), avisa 10 minutos antes, para não interromper a anterior.

/** O mínimo que o lembrete precisa saber de uma sessão. Horários "2026-09-28T09:00". */
export interface ReminderSession {
  id: string
  patientName: string
  startsAt: string
  endsAt: string
  status: string
}

export const REGULAR_LEAD_MINUTES = 15
export const BACK_TO_BACK_LEAD_MINUTES = 10

/** Situações que ocupam o horário (a sessão anterior que "prende" a psicóloga). */
const OCCUPYING = new Set(['SCHEDULED', 'COMPLETED', 'NO_SHOW'])

/** "2026-09-28T09:00" -> Date local (nunca UTC). */
export function toLocalDate(dateTime: string): Date {
  const [datePart, timePart] = dateTime.split('T')
  const [year, month, day] = datePart.split('-').map(Number)
  const [hours, minutes] = timePart.split(':').map(Number)
  return new Date(year, month - 1, day, hours, minutes)
}

/** Quantos minutos antes avisar desta sessão. */
export function leadMinutes(session: ReminderSession, all: ReminderSession[]): number {
  const start = toLocalDate(session.startsAt).getTime()
  const windowStart = start - REGULAR_LEAD_MINUTES * 60_000
  const comesRightAfterAnother = all.some((other) => {
    if (other.id === session.id || !OCCUPYING.has(other.status)) return false
    const otherStart = toLocalDate(other.startsAt).getTime()
    const otherEnd = toLocalDate(other.endsAt).getTime()
    return otherStart < start && otherEnd > windowStart && otherEnd <= start
  })
  return comesRightAfterAnother ? BACK_TO_BACK_LEAD_MINUTES : REGULAR_LEAD_MINUTES
}

/** Chave do aviso já dispensado. Leva o horário: se a sessão mudar de horário, avisa de novo. */
export function reminderKey(session: ReminderSession): string {
  return `${session.id}|${session.startsAt}`
}

export interface DueReminder {
  session: ReminderSession
  minutesLeft: number
}

/** Sessões agendadas cujo aviso já deveria estar na tela agora, da mais próxima para a mais distante. */
export function dueReminders(all: ReminderSession[], now: Date, dismissed: ReadonlySet<string>): DueReminder[] {
  const nowMs = now.getTime()
  return all
    .filter((session) => session.status === 'SCHEDULED' && !dismissed.has(reminderKey(session)))
    .map((session) => {
      const start = toLocalDate(session.startsAt).getTime()
      return { session, start, notifyAt: start - leadMinutes(session, all) * 60_000 }
    })
    .filter(({ start, notifyAt }) => nowMs >= notifyAt && nowMs < start)
    .sort((first, second) => first.start - second.start)
    .map(({ session, start }) => ({ session, minutesLeft: Math.ceil((start - nowMs) / 60_000) }))
}

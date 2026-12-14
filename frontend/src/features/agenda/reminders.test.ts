import { describe, expect, it } from 'vitest'
import { dueReminders, leadMinutes, reminderKey, type ReminderSession } from './reminders'

function session(id: string, start: string, end: string, status = 'SCHEDULED'): ReminderSession {
  return { id, patientName: `Paciente ${id}`, startsAt: `2026-12-17T${start}`, endsAt: `2026-12-17T${end}`, status }
}

const at = (time: string) => new Date(2026, 11, 17, Number(time.slice(0, 2)), Number(time.slice(3, 5)))

describe('leadMinutes', () => {
  it('avisa 15 minutos antes de uma sessão sozinha', () => {
    const alone = session('a', '16:00', '16:50')
    expect(leadMinutes(alone, [alone])).toBe(15)
  })

  it('avisa 10 minutos antes quando vem logo depois de outra', () => {
    const first = session('a', '18:00', '18:50')
    const second = session('b', '19:00', '19:50')
    expect(leadMinutes(second, [first, second])).toBe(10)
  })

  it('a anterior cancelada ou reagendada não conta', () => {
    const cancelled = session('a', '18:00', '18:50', 'CANCELLED')
    const moved = session('c', '18:00', '18:50', 'RESCHEDULED')
    const second = session('b', '19:00', '19:50')
    expect(leadMinutes(second, [cancelled, moved, second])).toBe(15)
  })

  it('anterior que termina mais de 15 minutos antes não conta', () => {
    const early = session('a', '17:00', '17:40')
    const second = session('b', '19:00', '19:50')
    expect(leadMinutes(second, [early, second])).toBe(15)
  })
})

describe('dueReminders', () => {
  const thielle = session('t', '09:00', '09:50')
  const giulia = session('g', '16:00', '16:50')
  const maria = session('m', '18:00', '18:50')
  const samela = session('s', '19:00', '19:50')
  const day = [thielle, giulia, maria, samela]

  it('nada antes da hora do aviso', () => {
    expect(dueReminders(day, at('15:44'), new Set())).toEqual([])
  })

  it('aparece 15 minutos antes, com os minutos que faltam', () => {
    expect(dueReminders(day, at('15:45'), new Set())).toEqual([{ session: giulia, minutesLeft: 15 }])
    expect(dueReminders(day, at('15:58'), new Set())).toEqual([{ session: giulia, minutesLeft: 2 }])
  })

  it('sessão seguida de outra: só aparece 10 minutos antes', () => {
    expect(dueReminders(day, at('18:45'), new Set())).toEqual([])
    expect(dueReminders(day, at('18:50'), new Set())).toEqual([{ session: samela, minutesLeft: 10 }])
  })

  it('some quando a sessão começa ou quando é dispensado', () => {
    expect(dueReminders(day, at('16:00'), new Set())).toEqual([])
    expect(dueReminders(day, at('15:50'), new Set([reminderKey(giulia)]))).toEqual([])
  })

  it('não avisa de sessão que não está agendada', () => {
    const cancelled = session('x', '16:00', '16:50', 'CANCELLED')
    expect(dueReminders([cancelled], at('15:50'), new Set())).toEqual([])
  })
})

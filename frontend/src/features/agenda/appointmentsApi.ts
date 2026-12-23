import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../../shared/api/client'

/** Compromisso da psicóloga (o que não é sessão). Horários "2026-09-28T09:00", fim no mesmo dia. */
export interface Appointment {
  id: string
  title: string
  startsAt: string
  endsAt: string
  /** O mesmo em todas as repetições de um compromisso recorrente; null se for único. */
  seriesId: string | null
}

export const APPOINTMENTS_KEY = ['appointments'] as const

export function useAppointments(from: string, to: string) {
  return useQuery({
    queryKey: [...APPOINTMENTS_KEY, from, to],
    queryFn: () => api<Appointment[]>(`/appointments?${new URLSearchParams({ from, to })}`),
  })
}

export type AppointmentRepeat = 'WEEKDAYS' | 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY'

export interface AppointmentInput {
  title: string
  startsAt: string
  endsAt: string
  repeat?: AppointmentRepeat
  /** Último dia possível da repetição, "2027-12-16". Só com repeat. */
  repeatUntil?: string
}

/** Cria (sem id) ou altera (com id; following = também os próximos da série) um compromisso. Recarrega a agenda também se falhar. */
export function useSaveAppointment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input, following = false }: { id?: string; input: AppointmentInput; following?: boolean }) =>
      id
        ? api<Appointment>(`/appointments/${id}?following=${following}`, { method: 'PUT', body: input })
        : api<Appointment>('/appointments', { method: 'POST', body: input }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: APPOINTMENTS_KEY }),
  })
}

export function useDeleteAppointment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, following }: { id: string; following: boolean }) =>
      api<void>(`/appointments/${id}?following=${following}`, { method: 'DELETE' }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: APPOINTMENTS_KEY }),
  })
}

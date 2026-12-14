import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../../shared/api/client'

/** Compromisso da psicóloga (o que não é sessão). Horários "2026-09-28T09:00", fim no mesmo dia. */
export interface Appointment {
  id: string
  title: string
  startsAt: string
  endsAt: string
}

export const APPOINTMENTS_KEY = ['appointments'] as const

export function useAppointments(from: string, to: string) {
  return useQuery({
    queryKey: [...APPOINTMENTS_KEY, from, to],
    queryFn: () => api<Appointment[]>(`/appointments?${new URLSearchParams({ from, to })}`),
  })
}

export interface AppointmentInput {
  title: string
  startsAt: string
  endsAt: string
}

/** Cria (sem id) ou altera (com id) um compromisso. Recarrega a agenda também se falhar. */
export function useSaveAppointment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: AppointmentInput }) =>
      id
        ? api<Appointment>(`/appointments/${id}`, { method: 'PUT', body: input })
        : api<Appointment>('/appointments', { method: 'POST', body: input }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: APPOINTMENTS_KEY }),
  })
}

export function useDeleteAppointment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api<void>(`/appointments/${id}`, { method: 'DELETE' }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: APPOINTMENTS_KEY }),
  })
}

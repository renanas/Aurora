import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../../shared/api/client'

const DAYS_OFF_KEY = ['days-off'] as const

/** Dias ("2026-12-25") em que a psicóloga não atende. */
export function useDaysOff(from: string, to: string) {
  return useQuery({
    queryKey: [...DAYS_OFF_KEY, from, to],
    queryFn: () => api<string[]>(`/days-off?${new URLSearchParams({ from, to })}`),
  })
}

/** Marca (off = true) ou desmarca um dia sem atendimento. */
export function useSetDayOff() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ day, off }: { day: string; off: boolean }) =>
      api<void>(`/days-off/${day}`, { method: off ? 'PUT' : 'DELETE' }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: DAYS_OFF_KEY }),
  })
}

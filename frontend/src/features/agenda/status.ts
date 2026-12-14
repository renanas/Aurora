import type { SessionStatus } from './api';

export const statusLabel: Record<SessionStatus, string> = {
  SCHEDULED: 'Agendada',
  COMPLETED: 'Realizada',
  CANCELLED: 'Cancelada',
  NO_SHOW: 'Faltou',
  RESCHEDULED: 'Reagendada',
};

/*
 * Paleta da agenda. Todos os blocos têm a mesma força: fundo 200, borda 500, texto 950
 * (o amarelo dos compromissos usa borda 600: a 500 some no fundo claro).
 * Só o horário fixo de uma sessão reagendada fica mais apagado, de propósito.
 *   roxo = agendada · verde = realizada · rosa = falta · cinza riscado = cancelada
 *   azul = reagendada (no horário novo) · amarelo = compromisso (AgendaPage)
 * Escritas por extenso para o Tailwind encontrá-las.
 */
export const statusBlockClasses: Record<SessionStatus, string> = {
  SCHEDULED: 'bg-indigo-200 border-indigo-500 text-indigo-950',
  COMPLETED: 'bg-emerald-200 border-emerald-500 text-emerald-950',
  CANCELLED: 'bg-slate-200 border-slate-500 text-slate-700 line-through',
  NO_SHOW: 'bg-rose-200 border-rose-500 text-rose-950',
  RESCHEDULED: 'bg-slate-50 border-dashed border-slate-300 text-slate-400',
};

/** Classes da etiqueta de status no painel (mesma força dos blocos). */
export const statusBadgeClasses: Record<SessionStatus, string> = {
  SCHEDULED: 'bg-indigo-200 text-indigo-950',
  COMPLETED: 'bg-emerald-200 text-emerald-950',
  CANCELLED: 'bg-slate-200 text-slate-800',
  NO_SHOW: 'bg-rose-200 text-rose-950',
  RESCHEDULED: 'bg-slate-100 text-slate-600',
};

export const cancellationLabel: Record<string, string> = {
  EARLY: 'Com antecedência (sem cobrança)',
  LATE: 'Em cima da hora (com cobrança)',
};

export const paymentLabel: Record<string, string> = {
  PENDING: 'Pendente',
  PAID: 'Pago',
};

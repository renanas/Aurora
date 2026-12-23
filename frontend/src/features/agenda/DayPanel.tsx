import { messageFor } from '../../shared/api/errors';
import { formatDateBR, parseDateString, timeOf, weekdayFull } from '../../shared/lib/dates';
import type { AgendaSession } from './api';
import { useSetDayOff } from './daysOffApi';
import { holidayName } from './holidays';
import { ActionButton } from './SessionPanel';

/** Um dia da agenda: mostra se é feriado e deixa marcar se a psicóloga vai atender ou não. */
export function DayPanel({
  day,
  isOff,
  scheduledSessions,
  onClose,
}: {
  day: string;
  isOff: boolean;
  /** Sessões ainda agendadas neste dia: continuam na agenda mesmo sem atendimento. */
  scheduledSessions: AgendaSession[];
  onClose: () => void;
}) {
  const setDayOff = useSetDayOff();
  const date = parseDateString(day)!;
  const holiday = holidayName(date);
  const choose = (off: boolean) =>
    off === isOff ? onClose() : setDayOff.mutate({ day, off }, { onSuccess: onClose });

  return (
    <>
      <div className="fixed inset-0 z-10 bg-slate-900/30" onClick={onClose} aria-hidden="true" />
      <aside
        className="fixed inset-y-0 right-0 z-20 w-full max-w-sm overflow-y-auto bg-white p-5 shadow-xl"
        aria-label="Dia da agenda"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-slate-900 first-letter:uppercase">{weekdayFull(date)}</h2>
            <p className="text-sm text-slate-600">{formatDateBR(day)}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3 py-1 text-slate-600 hover:bg-slate-100"
            aria-label="Fechar"
          >
            ✕
          </button>
        </div>

        {holiday && (
          <p className="mb-4 rounded-lg bg-red-100 px-3 py-2 text-sm font-medium text-red-900">Feriado: {holiday}</p>
        )}

        <p className="text-sm text-slate-700">
          {isOff ? 'Você marcou que não vai atender neste dia.' : 'Você vai atender neste dia.'}
        </p>

        {scheduledSessions.length > 0 && (
          <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <p className="font-medium">Sessões marcadas neste dia:</p>
            <ul className="mt-1 list-disc pl-5">
              {scheduledSessions.map((session) => (
                <li key={session.id}>
                  {timeOf(session.startsAt)} {session.patientName}
                </li>
              ))}
            </ul>
            <p className="mt-2">
              {isOff
                ? 'Elas continuam na agenda até você reagendar ou cancelar cada uma.'
                : 'Se não for atender, elas continuam na agenda até você reagendar ou cancelar cada uma.'}
            </p>
          </div>
        )}

        {setDayOff.isError && (
          <p role="alert" className="mt-4 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-900">
            {messageFor(setDayOff.error)}
          </p>
        )}

        <div className="mt-5 space-y-2">
          <ActionButton tone={isOff ? 'neutral' : 'primary'} disabled={setDayOff.isPending} onClick={() => choose(false)}>
            Vou atender
          </ActionButton>
          <ActionButton tone={isOff ? 'primary' : 'neutral'} disabled={setDayOff.isPending} onClick={() => choose(true)}>
            Não vou atender
          </ActionButton>
        </div>
      </aside>
    </>
  );
}

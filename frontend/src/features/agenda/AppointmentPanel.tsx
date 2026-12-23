import { useState } from 'react';
import { messageFor } from '../../shared/api/errors';
import { dateOf, parseDateString, timeOf, toDateString } from '../../shared/lib/dates';
import {
  useDeleteAppointment,
  useSaveAppointment,
  type Appointment,
  type AppointmentRepeat,
} from './appointmentsApi';
import { formatMinutes } from './clickSlot';
import { ActionButton, KindSwitch } from './SessionPanel';

/** "09:30" + 60 -> "10:30", sem passar de 23:59. */
function plusMinutes(time: string, minutes: number): string {
  const total = Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) + minutes;
  return formatMinutes(Math.min(total, 23 * 60 + 59));
}

/** O mesmo dia, um ano depois: até quando a repetição vai se a psicóloga não mudar. */
function oneYearAfter(dateText: string): string {
  const date = parseDateString(dateText);
  return date ? toDateString(new Date(date.getFullYear() + 1, date.getMonth(), date.getDate())) : '';
}

/**
 * Compromisso da psicóloga: criar (sem `appointment`) ou editar/apagar (com `appointment`).
 * Na criação, o seletor do topo volta para "Sessão" mantendo a data e o horário.
 */
export function AppointmentPanel({
  appointment,
  initialDate,
  initialTime,
  onClose,
  onCopy,
  onSwitchToSession,
}: {
  appointment?: Appointment;
  initialDate?: string;
  initialTime?: string;
  onClose: () => void;
  onCopy?: (appointment: Appointment) => void;
  onSwitchToSession?: (date: string, time: string) => void;
}) {
  const save = useSaveAppointment();
  const remove = useDeleteAppointment();
  const startTimeDefault = appointment ? timeOf(appointment.startsAt) : (initialTime ?? '09:00');
  const [title, setTitle] = useState(appointment?.title ?? '');
  const [date, setDate] = useState(appointment ? dateOf(appointment.startsAt) : (initialDate ?? ''));
  const [startTime, setStartTime] = useState(startTimeDefault);
  const [endTime, setEndTime] = useState(appointment ? timeOf(appointment.endsAt) : plusMinutes(startTimeDefault, 60));
  const [repeat, setRepeat] = useState<AppointmentRepeat | ''>('');
  const [chosenUntil, setChosenUntil] = useState<string | null>(null);
  const [following, setFollowing] = useState(false);
  const isSeries = Boolean(appointment?.seriesId);
  const repeatUntil = chosenUntil ?? oneYearAfter(date);
  const busy = save.isPending || remove.isPending;
  const ready = title.trim() !== '' && date !== '' && startTime !== '' && endTime !== '' && (repeat === '' || repeatUntil !== '');
  const endBeforeStart = ready && endTime <= startTime;
  const field = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900';

  const submit = () =>
    save.mutate(
      {
        id: appointment?.id,
        following,
        input: {
          title: title.trim(),
          startsAt: `${date}T${startTime}`,
          endsAt: `${date}T${endTime}`,
          ...(repeat !== '' && { repeat, repeatUntil }),
        },
      },
      { onSuccess: onClose },
    );

  const confirmDelete = () => {
    if (appointment && window.confirm(`Apagar o compromisso "${appointment.title}"${following ? ' deste dia e todos os próximos' : ''}?`)) {
      remove.mutate({ id: appointment.id, following }, { onSuccess: onClose });
    }
  };

  const error = save.error ?? remove.error;

  return (
    <>
      <div className="fixed inset-0 z-10 bg-slate-900/30" onClick={onClose} aria-hidden="true" />
      <aside
        className="fixed inset-y-0 right-0 z-20 w-full max-w-sm overflow-y-auto bg-white p-5 shadow-xl"
        aria-label={appointment ? 'Compromisso' : 'Novo compromisso'}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="text-xl font-semibold text-slate-900">{appointment ? 'Compromisso' : 'Novo compromisso'}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3 py-1 text-slate-600 hover:bg-slate-100"
            aria-label="Fechar"
          >
            ✕
          </button>
        </div>

        {!appointment && onSwitchToSession && (
          <KindSwitch current="appointment" onSwitch={() => onSwitchToSession(date, startTime)} />
        )}
        <p className="text-sm text-slate-600">
          Algo seu que ocupa a agenda (supervisão, curso, médico). Aparece em amarelo e não entra nos ganhos.
        </p>

        <label className="mt-4 block text-sm text-slate-700">
          Nome
          <input
            type="text"
            value={title}
            maxLength={120}
            placeholder="Ex.: supervisão"
            onChange={(event) => setTitle(event.target.value)}
            className={field}
          />
        </label>
        <label className="mt-3 block text-sm text-slate-700">
          Data
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} className={field} />
        </label>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="text-sm text-slate-700">
            Início
            <input
              type="time"
              value={startTime}
              onChange={(event) => setStartTime(event.target.value)}
              className={field}
            />
          </label>
          <label className="text-sm text-slate-700">
            Fim
            <input type="time" value={endTime} onChange={(event) => setEndTime(event.target.value)} className={field} />
          </label>
        </div>

        {!isSeries && (
          <label className="mt-3 block text-sm text-slate-700">
            Repetir
            <select
              value={repeat}
              onChange={(event) => setRepeat(event.target.value as AppointmentRepeat | '')}
              className={`${field} bg-white`}
            >
              <option value="">Não repete</option>
              <option value="WEEKDAYS">Todo dia útil (segunda a sexta)</option>
              <option value="WEEKLY">Toda semana</option>
              <option value="BIWEEKLY">A cada 2 semanas</option>
              <option value="MONTHLY">Todo mês, no mesmo dia</option>
            </select>
          </label>
        )}
        {!isSeries && repeat !== '' && (
          <label className="mt-3 block text-sm text-slate-700">
            Repetir até
            <input
              type="date"
              value={repeatUntil}
              min={date}
              onChange={(event) => setChosenUntil(event.target.value)}
              className={field}
            />
          </label>
        )}

        {isSeries && (
          <fieldset className="mt-4 rounded-lg border border-slate-200 p-3 text-sm text-slate-700">
            <legend className="px-1">Este compromisso se repete. Salvar ou apagar vale para:</legend>
            <label className="flex items-center gap-2 py-1">
              <input type="radio" name="scope" checked={!following} onChange={() => setFollowing(false)} />
              Só este dia
            </label>
            <label className="flex items-center gap-2 py-1">
              <input type="radio" name="scope" checked={following} onChange={() => setFollowing(true)} />
              Este dia e os próximos
            </label>
          </fieldset>
        )}

        {endBeforeStart && <p className="mt-3 text-sm text-rose-800">O fim precisa ser depois do início.</p>}

        {error && (
          <p role="alert" className="mt-4 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-900">
            {messageFor(error)}
          </p>
        )}

        <div className="mt-5 space-y-2">
          <ActionButton tone="primary" disabled={busy || !ready || endBeforeStart} onClick={submit}>
            {appointment ? 'Salvar' : 'Criar compromisso'}
          </ActionButton>
          {appointment && onCopy && (
            <ActionButton disabled={busy} onClick={() => onCopy(appointment)}>
              Copiar para outros horários
            </ActionButton>
          )}
          {appointment && (
            <ActionButton tone="danger" disabled={busy} onClick={confirmDelete}>
              Apagar compromisso
            </ActionButton>
          )}
          <ActionButton disabled={busy} onClick={onClose}>
            {appointment ? 'Fechar' : 'Cancelar'}
          </ActionButton>
        </div>
      </aside>
    </>
  );
}

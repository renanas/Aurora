import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from '../../shared/api/client';
import { timeOf, toDateString } from '../../shared/lib/dates';
import { SESSIONS_KEY, type AgendaSession } from './api';
import { dueReminders, reminderKey } from './reminders';

const DISMISSED_STORAGE_KEY = 'aurora.lembretes.dispensados';
const TICK_MS = 15_000;
const REFRESH_MS = 5 * 60_000;

function readDismissed(today: string): Set<string> {
  try {
    const stored = JSON.parse(localStorage.getItem(DISMISSED_STORAGE_KEY) ?? '[]') as unknown;
    if (!Array.isArray(stored)) return new Set();
    // A chave é "id|2026-12-17T19:00": guarda só as de hoje em diante.
    return new Set(stored.filter((key): key is string => typeof key === 'string' && key.split('|')[1] >= today));
  } catch {
    return new Set();
  }
}

function writeDismissed(keys: Set<string>) {
  try {
    localStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify([...keys]));
  } catch {
    // Sem armazenamento (aba privada): o aviso só volta se a página for recarregada.
  }
}

/**
 * Aviso na tela: "a sessão com Fulano começa em 15 minutos" (10, se vier logo depois de outra).
 * Funciona com o Aurora aberto em qualquer tela; com o aparelho bloqueado ou o navegador fechado, não avisa.
 */
export default function SessionReminder() {
  const [now, setNow] = useState(() => new Date());
  const today = toDateString(now);
  const [dismissed, setDismissed] = useState(() => readDismissed(today));

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), TICK_MS);
    return () => clearInterval(timer);
  }, []);

  // Mesma chave da agenda: reagendar ou cancelar lá atualiza o lembrete na hora.
  const todaySessions = useQuery({
    queryKey: [...SESSIONS_KEY, today, today],
    queryFn: () => api<AgendaSession[]>(`/sessions?${new URLSearchParams({ from: today, to: today })}`),
    refetchInterval: REFRESH_MS,
  });

  const due = dueReminders(todaySessions.data ?? [], now, dismissed);
  if (due.length === 0) return null;

  const dismiss = (key: string) => {
    const next = new Set(dismissed).add(key);
    setDismissed(next);
    writeDismissed(next);
  };

  return (
    <div className="fixed inset-x-0 top-4 z-50 flex flex-col items-center gap-3 px-4">
      {due.map(({ session, minutesLeft }) => (
        <div
          key={reminderKey(session)}
          role="alertdialog"
          aria-live="assertive"
          aria-label="Lembrete de sessão"
          className="w-full max-w-md rounded-xl border-2 border-indigo-600 bg-white p-4 shadow-2xl"
        >
          <p className="text-lg font-semibold text-slate-900">
            A sessão com {session.patientName} começa em {minutesLeft} {minutesLeft === 1 ? 'minuto' : 'minutos'}
          </p>
          <p className="mt-1 text-sm text-slate-600">Às {timeOf(session.startsAt)}.</p>
          <button
            type="button"
            onClick={() => dismiss(reminderKey(session))}
            className="mt-3 w-full rounded-lg border border-indigo-600 bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700"
          >
            Ok
          </button>
        </div>
      ))}
    </div>
  );
}

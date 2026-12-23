import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  addDays,
  dateOf,
  formatDayMonth,
  minutesOfDay,
  parseDateString,
  startOfWeek,
  timeOf,
  toDateString,
  weekdayShort,
} from '../../shared/lib/dates';
import { messageFor } from '../../shared/api/errors';
import { useSessionAction, useSessions } from './api';
import { AppointmentPanel } from './AppointmentPanel';
import { useAppointments, useSaveAppointment, type Appointment } from './appointmentsApi';
import { formatMinutes, minutesFromOffset, startThatFits } from './clickSlot';
import { DayPanel } from './DayPanel';
import { useDaysOff } from './daysOffApi';
import { dropTarget, type ColumnBox, type DropTarget } from './dragMove';
import { holidayName } from './holidays';
import { NewSessionPanel, SessionPanel } from './SessionPanel';
import { statusBlockClasses, statusLabel } from './status';
import { hourRange, layoutDay } from './weekLayout';

// Mesmo valor do backend (SystemConstants): o gerador cria sessões até hoje + 8 semanas.
// Se mudar lá, mude aqui.
const GENERATION_HORIZON_WEEKS = 8;
const HOUR_PX = 64;
/** No toque, segurar o bloco este tempo começa a arrastar; mexer o dedo antes disso é rolar a tela. */
const TOUCH_HOLD_MS = 400;
const TOUCH_SLOP_PX = 8;
const MOUSE_SLOP_PX = 5;

const APPOINTMENT_BLOCK_CLASSES = 'bg-yellow-200 border-yellow-600 text-yellow-950';
/** Sessão que saiu do horário fixo por um reagendamento (e ainda vai acontecer). */
const MOVED_BLOCK_CLASSES = 'bg-sky-200 border-sky-500 text-sky-950';

/** "ter 14:00": dia da semana e hora do horário fixo de uma sessão reagendada. */
function fixedLabel(fixedStartsAt: string): string {
  const fixedDay = parseDateString(dateOf(fixedStartsAt));
  return fixedDay ? `${weekdayShort(fixedDay)} ${timeOf(fixedStartsAt)}` : timeOf(fixedStartsAt);
}

/** Fundo listrado do dia sem atendimento (as cores acompanham o modo escuro). */
const DAY_OFF_BACKGROUND =
  'repeating-linear-gradient(135deg, var(--color-slate-200) 0 10px, var(--color-slate-100) 10px 20px)';

type ItemKind = 'session' | 'appointment';

/** Um bloco sendo arrastado: de onde saiu e onde cairia agora. */
interface DragState {
  id: string;
  kind: ItemKind;
  label: string;
  durationMinutes: number;
  grabOffsetMinutes: number;
  originDate: string;
  originStartMinutes: number;
  target: DropTarget;
}

/** Toque ou clique num bloco que ainda pode virar arraste (ou ser só um toque). */
interface PendingGesture extends Omit<DragState, 'target'> {
  pointerType: 'mouse' | 'touch';
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  holdTimer?: ReturnType<typeof setTimeout>;
}

export default function AgendaPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [selected, setSelected] = useState<{ kind: ItemKind; id: string } | null>(null);
  const [creating, setCreating] = useState<{ kind: ItemKind; date: string; time: string } | null>(null);
  /** Compromisso copiado: enquanto houver um, tocar num horário vazio cola em vez de abrir "Nova sessão". */
  const [copied, setCopied] = useState<Appointment | null>(null);
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);

  const today = useMemo(() => new Date(), []);
  const weekParam = searchParams.get('week');
  const parsedWeek = weekParam ? parseDateString(weekParam) : null;
  const weekStart = startOfWeek(parsedWeek ?? today);
  const weekEnd = addDays(weekStart, 6);

  const sessionsQuery = useSessions(toDateString(weekStart), toDateString(weekEnd));
  // A original de um reagendamento aparece apagada no horário fixo; a nova, em azul, no horário novo.
  // Reagendar de novo só move a nova (o servidor não cria outra), então nunca há mais de dois blocos.
  const sessions = useMemo(() => sessionsQuery.data ?? [], [sessionsQuery.data]);
  const appointmentsQuery = useAppointments(toDateString(weekStart), toDateString(weekEnd));
  const appointments = useMemo(() => appointmentsQuery.data ?? [], [appointmentsQuery.data]);
  const daysOffQuery = useDaysOff(toDateString(weekStart), toDateString(weekEnd));
  const daysOff = daysOffQuery.data ?? [];
  const sessionAction = useSessionAction();
  const saveAppointment = useSaveAppointment();

  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const todayString = toDateString(today);

  const { startHour, endHour } = hourRange(
    [...sessions, ...appointments].map((item) => ({
      startMin: minutesOfDay(item.startsAt),
      endMin: minutesOfDay(item.endsAt),
    })),
  );
  const hours = Array.from({ length: endHour - startHour }, (_, i) => startHour + i);
  const gridHeight = hours.length * HOUR_PX;

  const horizonDate = toDateString(addDays(today, GENERATION_HORIZON_WEEKS * 7));
  const beyondHorizon = toDateString(weekEnd) > horizonDate;

  const selectedSession =
    selected?.kind === 'session' ? (sessions.find((session) => session.id === selected.id) ?? null) : null;
  const selectedAppointment =
    selected?.kind === 'appointment'
      ? (appointments.find((appointment) => appointment.id === selected.id) ?? null)
      : null;

  // "Nova sessão": hoje, se hoje está na semana mostrada; senão, o primeiro dia dela.
  const defaultNewDate =
    todayString >= toDateString(weekStart) && todayString <= toDateString(weekEnd) ? todayString : toDateString(weekStart);

  const goToWeek = (date: Date) => {
    setSelected(null);
    setSearchParams({ week: toDateString(startOfWeek(date)) });
  };

  const startCreating = (kind: ItemKind, date: string, time: string) => {
    setSelected(null);
    setCreating({ kind, date, time });
  };

  const startCopying = (appointment: Appointment) => {
    setSelected(null);
    saveAppointment.reset();
    setCopied(appointment);
  };

  /** Cola uma cópia solta: mesmo nome e duração, sem repetir a série do original. */
  const pasteAt = (date: string, touchedMinutes: number) => {
    if (!copied || saveAppointment.isPending) return;
    const durationMinutes = minutesOfDay(copied.endsAt) - minutesOfDay(copied.startsAt);
    const startMinutes = startThatFits(touchedMinutes, durationMinutes);
    saveAppointment.mutate({
      input: {
        title: copied.title,
        startsAt: `${date}T${formatMinutes(startMinutes)}`,
        endsAt: `${date}T${formatMinutes(startMinutes + durationMinutes)}`,
      },
    });
  };

  // ---------- arrastar para reagendar ----------

  const bodyRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const columnRefs = useRef(new Map<string, HTMLDivElement>());
  const pendingRef = useRef<PendingGesture | null>(null);
  const dragRef = useRef<DragState | null>(null);
  /** Depois de soltar um bloco, o navegador ainda manda um "clique": ele não deve abrir o painel. */
  const ignoreClicksUntilRef = useRef(0);
  const lastTouchAtRef = useRef(0);

  // Os ouvintes do arraste são registrados uma vez; o que muda a cada render chega por aqui.
  const latestRef = useRef({ startHour, sessions, appointments });
  useLayoutEffect(() => {
    latestRef.current = { startHour, sessions, appointments };
  });

  const finishDrop = (dropped: DragState) => {
    const { target } = dropped;
    if (target.date === dropped.originDate && target.startMinutes === dropped.originStartMinutes) {
      return;
    }
    const newStart = `${target.date}T${formatMinutes(target.startMinutes)}`;
    if (dropped.kind === 'appointment') {
      const appointment = latestRef.current.appointments.find((item) => item.id === dropped.id);
      if (!appointment) return;
      saveAppointment.mutate({
        id: appointment.id,
        input: {
          title: appointment.title,
          startsAt: newStart,
          endsAt: `${target.date}T${formatMinutes(target.startMinutes + dropped.durationMinutes)}`,
        },
      });
      return;
    }
    const targetDay = parseDateString(target.date)!;
    const when = `${weekdayShort(targetDay)} ${formatDayMonth(targetDay)} às ${formatMinutes(target.startMinutes)}`;
    if (window.confirm(`Reagendar a sessão de ${dropped.label} para ${when}?`)) {
      sessionAction.mutate({ id: dropped.id, action: { kind: 'reschedule', startsAt: newStart } });
    }
  };
  const finishDropRef = useRef(finishDrop);
  useLayoutEffect(() => {
    finishDropRef.current = finishDrop;
  });

  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;

    const columnBoxes = (): ColumnBox[] =>
      [...columnRefs.current.entries()]
        .map(([date, element]) => {
          const rect = element.getBoundingClientRect();
          return { date, left: rect.left, right: rect.right, top: rect.top };
        })
        .sort((first, second) => first.left - second.left);

    const targetFor = (gesture: PendingGesture): DropTarget | null =>
      dropTarget({
        pointerX: gesture.lastX,
        pointerY: gesture.lastY,
        columns: columnBoxes(),
        hourPx: HOUR_PX,
        startHour: latestRef.current.startHour,
        grabOffsetMinutes: gesture.grabOffsetMinutes,
        durationMinutes: gesture.durationMinutes,
      });

    const activate = () => {
      const gesture = pendingRef.current;
      if (!gesture) return;
      const target = targetFor(gesture);
      if (!target) return;
      dragRef.current = {
        id: gesture.id,
        kind: gesture.kind,
        label: gesture.label,
        durationMinutes: gesture.durationMinutes,
        grabOffsetMinutes: gesture.grabOffsetMinutes,
        originDate: gesture.originDate,
        originStartMinutes: gesture.originStartMinutes,
        target,
      };
      setDrag(dragRef.current);
    };

    const cancelPending = () => {
      if (pendingRef.current?.holdTimer) clearTimeout(pendingRef.current.holdTimer);
      pendingRef.current = null;
    };

    /** Um bloco arrastável sob o dedo/ponteiro vira um gesto pendente. */
    const begin = (eventTarget: EventTarget | null, clientX: number, clientY: number, pointerType: 'mouse' | 'touch') => {
      const element = (eventTarget as HTMLElement | null)?.closest<HTMLElement>('[data-drag-id]');
      if (!element) return;
      const id = element.dataset.dragId!;
      const kind = element.dataset.dragKind as ItemKind;
      const { sessions: currentSessions, appointments: currentAppointments } = latestRef.current;
      const item =
        kind === 'session'
          ? currentSessions.find((session) => session.id === id)
          : currentAppointments.find((appointment) => appointment.id === id);
      if (!item) return;
      const startMinutes = minutesOfDay(item.startsAt);
      const rect = element.getBoundingClientRect();
      cancelPending();
      pendingRef.current = {
        id,
        kind,
        label: 'patientName' in item ? item.patientName : item.title,
        durationMinutes: minutesOfDay(item.endsAt) - startMinutes,
        grabOffsetMinutes: ((clientY - rect.top) / HOUR_PX) * 60,
        originDate: dateOf(item.startsAt),
        originStartMinutes: startMinutes,
        pointerType,
        startX: clientX,
        startY: clientY,
        lastX: clientX,
        lastY: clientY,
        holdTimer: pointerType === 'touch' ? setTimeout(activate, TOUCH_HOLD_MS) : undefined,
      };
    };

    /** Devolve true se o gesto virou (ou já era) arraste: aí a tela não deve rolar. */
    const moveTo = (clientX: number, clientY: number): boolean => {
      const gesture = pendingRef.current;
      if (!gesture) return false;
      gesture.lastX = clientX;
      gesture.lastY = clientY;
      if (!dragRef.current) {
        const distance = Math.hypot(clientX - gesture.startX, clientY - gesture.startY);
        if (gesture.pointerType === 'mouse' && distance > MOUSE_SLOP_PX) {
          activate();
        } else if (gesture.pointerType === 'touch' && distance > TOUCH_SLOP_PX) {
          cancelPending(); // mexeu antes de segurar: é rolagem, não arraste
        }
        return dragRef.current !== null;
      }
      const target = targetFor(gesture);
      if (target) {
        dragRef.current = { ...dragRef.current, target };
        setDrag(dragRef.current);
      }
      return true;
    };

    const end = () => {
      const dropped = dragRef.current;
      cancelPending();
      dragRef.current = null;
      if (dropped) {
        ignoreClicksUntilRef.current = Date.now() + 500;
        setDrag(null);
        finishDropRef.current(dropped);
      }
    };

    const onMouseDown = (event: MouseEvent) => {
      // Depois de um toque, o navegador imita um clique de mouse: ignorar.
      if (event.button !== 0 || Date.now() - lastTouchAtRef.current < 800) return;
      begin(event.target, event.clientX, event.clientY, 'mouse');
    };
    const onMouseMove = (event: MouseEvent) => {
      if (moveTo(event.clientX, event.clientY)) event.preventDefault();
    };
    const onTouchStart = (event: TouchEvent) => {
      lastTouchAtRef.current = Date.now();
      if (event.touches.length !== 1) {
        cancelPending();
        return;
      }
      const touch = event.touches[0];
      begin(event.target, touch.clientX, touch.clientY, 'touch');
    };
    const onTouchMove = (event: TouchEvent) => {
      lastTouchAtRef.current = Date.now();
      const touch = event.touches[0];
      if (touch && moveTo(touch.clientX, touch.clientY) && event.cancelable) event.preventDefault();
    };
    const onTouchEnd = () => {
      lastTouchAtRef.current = Date.now();
      end();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && dragRef.current) {
        cancelPending();
        dragRef.current = null;
        setDrag(null);
      }
    };

    body.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', end);
    body.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd);
    window.addEventListener('touchcancel', onTouchEnd);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      cancelPending();
      body.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', end);
      body.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  /** O clique que o navegador manda logo depois de soltar um bloco não abre o painel. */
  const isClickAfterDrop = () => Date.now() < ignoreClicksUntilRef.current;

  const openItem = (kind: ItemKind, id: string) => {
    if (isClickAfterDrop()) return;
    setCreating(null);
    setSelected({ kind, id });
  };

  const dropError = sessionAction.error ?? saveAppointment.error;
  const loadError = sessionsQuery.error ?? appointmentsQuery.error ?? daysOffQuery.error;
  const isLoading = sessionsQuery.isLoading || appointmentsQuery.isLoading;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Agenda</h1>
          <p className="text-sm text-slate-600">
            {formatDayMonth(weekStart)} a {formatDayMonth(weekEnd)} de {weekEnd.getFullYear()}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => startCreating('session', defaultNewDate, '09:00')}
            className="rounded-lg border border-indigo-600 bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700"
          >
            Nova sessão
          </button>
          <button
            type="button"
            onClick={() => startCreating('appointment', defaultNewDate, '09:00')}
            className="rounded-lg border border-yellow-600 bg-yellow-200 px-4 py-2 font-medium text-yellow-950 hover:bg-yellow-300"
          >
            Novo compromisso
          </button>
          <button
            type="button"
            onClick={() => goToWeek(addDays(weekStart, -7))}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-slate-700 hover:bg-slate-50"
            aria-label="Semana anterior"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={() => goToWeek(today)}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-slate-700 hover:bg-slate-50"
          >
            Hoje
          </button>
          <button
            type="button"
            onClick={() => goToWeek(addDays(weekStart, 7))}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-slate-700 hover:bg-slate-50"
            aria-label="Próxima semana"
          >
            ›
          </button>
        </div>
      </div>

      {beyondHorizon && (
        <p className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          As sessões recorrentes são criadas até {GENERATION_HORIZON_WEEKS} semanas à frente. Esta semana pode aparecer
          incompleta ou vazia por isso, e não por falta de horário.
        </p>
      )}

      {loadError && (
        <p role="alert" className="mb-4 rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900">
          {messageFor(loadError)}
        </p>
      )}

      {dropError && !selected && !creating && (
        <p role="alert" className="mb-4 rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900">
          {messageFor(dropError)}
        </p>
      )}

      <p className="mb-2 text-xs text-slate-500">
        Para reagendar, segure a sessão e arraste para o novo horário. Compromissos aparecem em amarelo; sessão reagendada fica em azul, e o horário fixo dela, apagado.
        Toque na data para marcar um dia em que não vai atender.
      </p>

      <div className="rounded-xl border border-slate-200 bg-white">
        {/*
          Cabeçalho dos dias: fica preso no topo da tela quando a página desce. Está fora da área que rola
          para os lados (dentro dela o "sticky" não acompanha a página), então segue o scroll lateral da grade.
        */}
        <div
          ref={headerRef}
          className="sticky top-0 z-[6] overflow-hidden rounded-t-xl border-b border-slate-200 bg-white shadow-sm"
        >
          <div className="grid min-w-[760px] grid-cols-[3rem_repeat(7,minmax(0,1fr))]">
            <div />
            {days.map((day) => {
              const dayString = toDateString(day);
              const isToday = dayString === todayString;
              const holiday = holidayName(day);
              const dayClasses = holiday
                ? 'bg-red-100 text-red-900 hover:bg-red-200'
                : isToday
                  ? 'bg-indigo-50 text-indigo-900 hover:bg-indigo-100'
                  : 'text-slate-700 hover:bg-slate-50';
              return (
                <button
                  key={dayString}
                  type="button"
                  onClick={() => setOpenDay(dayString)}
                  className={`flex min-w-0 flex-col items-center px-1 py-2 text-sm ${dayClasses} ${isToday ? 'font-semibold' : ''}`}
                  aria-label={`${weekdayShort(day)} ${formatDayMonth(day)}${holiday ? `, feriado: ${holiday}` : ''}${daysOff.includes(dayString) ? ', sem atendimento' : ''}`}
                >
                  <span className="capitalize">{weekdayShort(day)}</span>
                  <span>{formatDayMonth(day)}</span>
                  {holiday && <span className="max-w-full truncate text-xs font-medium">{holiday}</span>}
                </button>
              );
            })}
          </div>
        </div>

        <div
          className="overflow-x-auto rounded-b-xl"
          onScroll={(event) => {
            if (headerRef.current) headerRef.current.scrollLeft = event.currentTarget.scrollLeft;
          }}
        >
          {/* Corpo: coluna de horas + 7 dias */}
          <div ref={bodyRef} className="grid min-w-[760px] grid-cols-[3rem_repeat(7,minmax(0,1fr))]">
            <div className="relative" style={{ height: gridHeight }}>
              {hours.map((hour, hourIndex) => (
                <div
                  key={hour}
                  className="absolute right-1 -translate-y-1/2 text-xs text-slate-500"
                  style={{ top: hourIndex * HOUR_PX }}
                >
                  {hourIndex > 0 ? `${String(hour).padStart(2, '0')}:00` : ''}
                </div>
              ))}
            </div>

            {days.map((day) => {
              const dayString = toDateString(day);
              const daySessions = sessions.filter((session) => dateOf(session.startsAt) === dayString);
              const dayAppointments = appointments.filter((appointment) => dateOf(appointment.startsAt) === dayString);
              const positioned = layoutDay(
                [...daySessions, ...dayAppointments].map((item) => ({
                  id: item.id,
                  startMin: minutesOfDay(item.startsAt),
                  endMin: minutesOfDay(item.endsAt),
                })),
              );
              const isDayOff = daysOff.includes(dayString);
              const dayHoliday = holidayName(day);
              const ghost = drag && drag.target.date === dayString ? drag : null;
              return (
                <div
                  key={dayString}
                  ref={(element) => {
                    if (element) columnRefs.current.set(dayString, element);
                    else columnRefs.current.delete(dayString);
                  }}
                  className={`relative cursor-cell border-l border-slate-200 ${dayString === todayString ? 'bg-indigo-50/30' : ''}`}
                  style={{ height: gridHeight, background: isDayOff ? DAY_OFF_BACKGROUND : undefined }}
                  onClick={(event) => {
                    // Só o toque em espaço vazio conta; o toque num bloco abre o painel dele.
                    if (event.target !== event.currentTarget || isClickAfterDrop()) {
                      return;
                    }
                    if (isDayOff && !copied) {
                      setOpenDay(dayString);
                      return;
                    }
                    const offset = event.clientY - event.currentTarget.getBoundingClientRect().top;
                    const touchedMinutes = minutesFromOffset(offset, HOUR_PX, startHour);
                    if (copied) {
                      pasteAt(dayString, touchedMinutes);
                      return;
                    }
                    startCreating('session', dayString, formatMinutes(touchedMinutes));
                  }}
                >
                  {hours.map((hour, hourIndex) => (
                    <div
                      key={hour}
                      className="pointer-events-none absolute inset-x-0 border-t border-slate-100"
                      style={{ top: hourIndex * HOUR_PX }}
                    />
                  ))}
                  {isDayOff && (
                    <div className="pointer-events-none absolute inset-x-1 top-2 rounded-md bg-white px-1 py-2 text-center text-xs text-slate-700 shadow-sm">
                      {dayHoliday && <div className="font-semibold">{dayHoliday}</div>}
                      <div>Não vou atender</div>
                    </div>
                  )}
                  {positioned.map((positionedItem) => {
                    const top = ((positionedItem.startMin - startHour * 60) / 60) * HOUR_PX;
                    const height = ((positionedItem.endMin - positionedItem.startMin) / 60) * HOUR_PX;
                    const box = {
                      top,
                      height: height - 2,
                      left: `calc(${(positionedItem.column / positionedItem.columns) * 100}% + 2px)`,
                      width: `calc(${100 / positionedItem.columns}% - 4px)`,
                    };
                    const isDragged = drag?.id === positionedItem.id;
                    const isSelected = selected?.id === positionedItem.id;
                    const session = daySessions.find((daySession) => daySession.id === positionedItem.id);
                    if (session) {
                      const hasOverlap = session.overlapsWith.length > 0;
                      const draggable = session.status === 'SCHEDULED';
                      const moved = session.fixedStartsAt !== null && session.status === 'SCHEDULED';
                      return (
                        <button
                          key={positionedItem.id}
                          type="button"
                          data-drag-id={draggable ? session.id : undefined}
                          data-drag-kind="session"
                          onClick={() => openItem('session', session.id)}
                          className={`absolute select-none overflow-hidden rounded-md border px-1.5 py-1 text-left text-xs leading-tight shadow-sm [-webkit-touch-callout:none] ${moved ? MOVED_BLOCK_CLASSES : statusBlockClasses[session.status]} ${hasOverlap ? '!border-amber-500 ring-2 ring-amber-300' : ''} ${isSelected ? 'outline outline-2 outline-indigo-600' : ''} ${isDragged ? 'opacity-40' : ''}`}
                          style={box}
                          aria-label={`${session.patientName}, ${timeOf(session.startsAt)}, ${statusLabel[session.status]}${moved ? ', reagendada' : ''}${hasOverlap ? ', conflito de horário' : ''}`}
                        >
                          <div className="font-semibold">{timeOf(session.startsAt)}</div>
                          <div className="truncate">{session.patientName}</div>
                          {moved && session.fixedStartsAt && (
                            <div className="truncate opacity-80">Fixo: {fixedLabel(session.fixedStartsAt)}</div>
                          )}
                        </button>
                      );
                    }
                    const appointment = dayAppointments.find((item) => item.id === positionedItem.id) as Appointment;
                    return (
                      <button
                        key={positionedItem.id}
                        type="button"
                        data-drag-id={appointment.id}
                        data-drag-kind="appointment"
                        onClick={() => openItem('appointment', appointment.id)}
                        className={`absolute select-none overflow-hidden rounded-md border px-1.5 py-1 text-left text-xs leading-tight shadow-sm [-webkit-touch-callout:none] ${APPOINTMENT_BLOCK_CLASSES} ${isSelected ? 'outline outline-2 outline-yellow-700' : ''} ${isDragged ? 'opacity-40' : ''}`}
                        style={box}
                        aria-label={`Compromisso: ${appointment.title}, ${timeOf(appointment.startsAt)} às ${timeOf(appointment.endsAt)}`}
                      >
                        <div className="font-semibold">
                          {timeOf(appointment.startsAt)}–{timeOf(appointment.endsAt)}
                        </div>
                        <div className="truncate">
                          {appointment.seriesId && <span aria-label="recorrente">↻ </span>}
                          {appointment.title}
                        </div>
                      </button>
                    );
                  })}
                  {ghost && (
                    <div
                      className={`pointer-events-none absolute inset-x-0.5 z-[5] rounded-md border-2 border-dashed px-1.5 py-1 text-xs font-semibold shadow-lg ${ghost.kind === 'appointment' ? 'border-yellow-700 bg-yellow-200/90 text-yellow-950' : 'border-indigo-600 bg-indigo-200/90 text-indigo-950'}`}
                      style={{
                        top: ((ghost.target.startMinutes - startHour * 60) / 60) * HOUR_PX,
                        height: (ghost.durationMinutes / 60) * HOUR_PX - 2,
                      }}
                    >
                      <div>{formatMinutes(ghost.target.startMinutes)}</div>
                      <div className="truncate font-normal">{ghost.label}</div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {isLoading && <p className="mt-4 text-sm text-slate-600">Carregando a agenda…</p>}

      {!isLoading && !loadError && sessions.length === 0 && appointments.length === 0 && (
        <p className="mt-4 rounded-lg bg-slate-100 px-4 py-3 text-sm text-slate-700">
          Nenhuma sessão nesta semana. Para preencher a agenda, abra um paciente e defina o horário recorrente.
        </p>
      )}

      {selectedSession && (
        <SessionPanel
          key={selectedSession.id}
          session={selectedSession}
          all={sessions}
          onClose={() => setSelected(null)}
        />
      )}

      {selectedAppointment && (
        <AppointmentPanel
          key={selectedAppointment.id}
          appointment={selectedAppointment}
          onClose={() => setSelected(null)}
          onCopy={startCopying}
        />
      )}

      {copied && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-4 z-[7] mx-auto flex max-w-xl items-center justify-between gap-3 rounded-xl border border-yellow-600 bg-yellow-200 px-4 py-3 text-sm text-yellow-950 shadow-xl"
        >
          <span>
            <strong>{copied.title}</strong> copiado. Toque num horário vazio para colar, quantas vezes quiser.
          </span>
          <button
            type="button"
            onClick={() => setCopied(null)}
            className="shrink-0 rounded-lg border border-yellow-600 px-3 py-2 font-medium hover:bg-yellow-300"
          >
            Terminar
          </button>
        </div>
      )}

      {openDay && (
        <DayPanel
          key={openDay}
          day={openDay}
          isOff={daysOff.includes(openDay)}
          scheduledSessions={sessions.filter(
            (session) => session.status === 'SCHEDULED' && dateOf(session.startsAt) === openDay,
          )}
          onClose={() => setOpenDay(null)}
        />
      )}

      {creating?.kind === 'session' && (
        <NewSessionPanel
          initialDate={creating.date}
          initialTime={creating.time}
          onClose={() => setCreating(null)}
          onSwitchToAppointment={(date, time) => setCreating({ kind: 'appointment', date, time })}
        />
      )}

      {creating?.kind === 'appointment' && (
        <AppointmentPanel
          initialDate={creating.date}
          initialTime={creating.time}
          onClose={() => setCreating(null)}
          onSwitchToSession={(date, time) => setCreating({ kind: 'session', date, time })}
        />
      )}
    </div>
  );
}

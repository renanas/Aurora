-- Reagendar uma sessão que já veio de um reagendamento agora só muda o horário dela (não cria outra),
-- e desfazer apaga a sessão nova. Aqui as sobras do jeito antigo somem da agenda:
--   1. cadeias original -> reagendada -> reagendada -> atual viram original -> atual
--      (as do meio, REAGENDADAS e sem pagamento, são apagadas);
--   2. sessão reagendada que voltou para o horário fixo desfaz o reagendamento: a original volta a AGENDADA,
--      com o pagamento da nova, e a nova é apagada;
--   3. sessões novas canceladas por "desfazer reagendamento" (a original já voltou), sem pagamento, são apagadas.

CREATE TEMP TABLE reschedule_root ON COMMIT DROP AS
WITH RECURSIVE chain (id, root_id) AS (
    SELECT id, id FROM therapy_session WHERE rescheduled_from_id IS NULL
    UNION ALL
    SELECT child.id, chain.root_id
    FROM therapy_session child
    JOIN chain ON child.rescheduled_from_id = chain.id
)
SELECT id, root_id FROM chain;

CREATE TEMP TABLE reschedule_middle ON COMMIT DROP AS
SELECT id FROM therapy_session
WHERE rescheduled_from_id IS NOT NULL
  AND status = 'RESCHEDULED';

CREATE TEMP TABLE reschedule_repoint ON COMMIT DROP AS
SELECT session.id, root.root_id
FROM therapy_session session
JOIN reschedule_root root ON root.id = session.id
WHERE session.rescheduled_from_id IN (SELECT id FROM reschedule_middle)
  AND session.status <> 'RESCHEDULED';

UPDATE therapy_session SET rescheduled_from_id = NULL
WHERE id IN (SELECT id FROM reschedule_repoint);

DELETE FROM therapy_session WHERE id IN (SELECT id FROM reschedule_middle);

UPDATE therapy_session session SET rescheduled_from_id = repoint.root_id
FROM reschedule_repoint repoint
WHERE session.id = repoint.id;

UPDATE therapy_session original
SET status = 'SCHEDULED', payment_status = back.payment_status, paid_at = back.paid_at, updated_at = now()
FROM therapy_session back
WHERE back.rescheduled_from_id = original.id
  AND original.status = 'RESCHEDULED'
  AND back.status = 'SCHEDULED'
  AND back.starts_at = original.starts_at;

DELETE FROM therapy_session back
USING therapy_session original
WHERE back.rescheduled_from_id = original.id
  AND original.status = 'SCHEDULED'
  AND back.status = 'SCHEDULED'
  AND back.starts_at = original.starts_at;

DELETE FROM therapy_session undone
USING therapy_session original
WHERE undone.rescheduled_from_id = original.id
  AND undone.status = 'CANCELLED'
  AND undone.payment_status = 'PENDING'
  AND original.status <> 'RESCHEDULED';

-- V6: a situação "confirmada" deixa de existir. Toda sessão marcada já é considerada confirmada,
-- e a psicóloga só reagenda, cancela ou registra o desfecho. As confirmadas voltam a ser agendadas.

UPDATE therapy_session SET status = 'SCHEDULED', updated_at = now() WHERE status = 'CONFIRMED';

ALTER TABLE therapy_session DROP CONSTRAINT ck_session_status;
ALTER TABLE therapy_session ADD CONSTRAINT ck_session_status CHECK (status IN
    ('SCHEDULED','COMPLETED','CANCELLED','NO_SHOW','RESCHEDULED'));

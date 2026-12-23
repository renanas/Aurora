-- V10: compromissos recorrentes. As repetições são criadas de uma vez, até a data escolhida (no máximo
-- 2 anos), e cada uma é um compromisso normal. series_id só liga as que nasceram juntas, para editar ou
-- apagar "este e os próximos". Nulo = compromisso único.

ALTER TABLE appointment ADD COLUMN series_id uuid;

CREATE INDEX idx_appointment_series ON appointment (series_id, starts_at) WHERE series_id IS NOT NULL;

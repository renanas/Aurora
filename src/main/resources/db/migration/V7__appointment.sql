-- V7: compromissos da psicóloga (supervisão, curso, médico...). Não têm paciente nem valor:
-- só ocupam um horário na agenda, que os mostra com outra cor. Não entram nos ganhos.

CREATE TABLE appointment (
    id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    psychologist_id   uuid        NOT NULL REFERENCES app_user (id),
    title             text        NOT NULL
                      CONSTRAINT ck_appointment_title CHECK (length(btrim(title)) BETWEEN 1 AND 120),
    starts_at         timestamp   NOT NULL,   -- horário local (America/Sao_Paulo)
    duration_minutes  smallint    NOT NULL
                      CONSTRAINT ck_appointment_duration CHECK (duration_minutes BETWEEN 5 AND 1440),
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now(),
    version           bigint      NOT NULL DEFAULT 0
);

CREATE INDEX idx_appointment_psychologist_starts_at ON appointment (psychologist_id, starts_at);

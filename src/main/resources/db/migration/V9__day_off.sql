-- V9: dias em que a psicóloga não atende (feriado, folga, férias). Só a marcação do dia: as sessões
-- que já estavam nele continuam na agenda até ela reagendar ou cancelar.
-- A lista de feriados não fica no banco: é calculada na tela.

CREATE TABLE day_off (
    psychologist_id   uuid        NOT NULL REFERENCES app_user (id),
    day               date        NOT NULL,
    created_at        timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (psychologist_id, day)
);

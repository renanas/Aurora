package br.com.aurora.scheduling.application;

import java.time.LocalDate;
import java.time.LocalDateTime;

/** repeat: nome de um AppointmentRepeat, ou nulo se não repete. repeatUntil só vale com repeat. */
public record AppointmentInput(String title, LocalDateTime startsAt, LocalDateTime endsAt, String repeat,
        LocalDate repeatUntil) {
}

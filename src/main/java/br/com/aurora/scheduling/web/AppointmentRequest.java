package br.com.aurora.scheduling.web;

import br.com.aurora.scheduling.application.AppointmentInput;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

/**
 * Horários "2026-09-28T09:00" (sem segundos e sem fuso). O fim é no mesmo dia do início.
 * repeat e repeatUntil são opcionais: sem eles, o compromisso acontece uma vez só.
 */
public record AppointmentRequest(
        @NotBlank(message = "Dê um nome ao compromisso.")
        @Size(max = 120, message = "O nome do compromisso pode ter até 120 caracteres.")
        String title,

        @NotBlank(message = "Informe a data e o horário de início.")
        @Pattern(regexp = RequestDateTimes.PATTERN, message = "Informe o início no formato 2026-09-28T09:00.")
        String startsAt,

        @NotBlank(message = "Informe o horário de fim.")
        @Pattern(regexp = RequestDateTimes.PATTERN, message = "Informe o fim no formato 2026-09-28T10:00.")
        String endsAt,

        @Pattern(regexp = "^(WEEKDAYS|WEEKLY|BIWEEKLY|MONTHLY)$", message = "Escolha uma repetição da lista.")
        String repeat,

        LocalDate repeatUntil) {

    AppointmentInput toInput() {
        return new AppointmentInput(title, RequestDateTimes.parse(startsAt), RequestDateTimes.parse(endsAt),
                repeat, repeatUntil);
    }
}

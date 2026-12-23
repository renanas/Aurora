package br.com.aurora.scheduling.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class AppointmentRepeatTest {

    private static LocalDate day(String text) {
        return LocalDate.parse(text);
    }

    @Test
    @DisplayName("dias úteis pulam sábado e domingo")
    void weekdays() {
        assertThat(AppointmentRepeat.WEEKDAYS.datesAfter(day("2026-12-17"), day("2026-12-22")))
                .containsExactly(day("2026-12-18"), day("2026-12-21"), day("2026-12-22"));
    }

    @Test
    @DisplayName("semanal e quinzenal incluem a data final e não a primeira")
    void weeklyAndBiweekly() {
        assertThat(AppointmentRepeat.WEEKLY.datesAfter(day("2026-12-16"), day("2026-12-30")))
                .containsExactly(day("2026-12-23"), day("2026-12-30"));
        assertThat(AppointmentRepeat.BIWEEKLY.datesAfter(day("2026-12-16"), day("2026-12-31")))
                .containsExactly(day("2026-12-30"));
    }

    @Test
    @DisplayName("mensal no dia 31 cai no último dia dos meses curtos e volta para o 31")
    void monthlyAtMonthEnd() {
        assertThat(AppointmentRepeat.MONTHLY.datesAfter(day("2027-01-31"), day("2027-03-31")))
                .containsExactly(day("2027-02-28"), day("2027-03-31"));
    }

    @Test
    @DisplayName("data final antes da primeira repetição: lista vazia")
    void empty() {
        assertThat(AppointmentRepeat.WEEKLY.datesAfter(day("2026-12-16"), day("2026-12-20"))).isEmpty();
    }
}

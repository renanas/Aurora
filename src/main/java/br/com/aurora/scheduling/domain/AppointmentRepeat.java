package br.com.aurora.scheduling.domain;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.List;
import java.util.stream.Stream;

/** De quanto em quanto tempo um compromisso se repete. */
public enum AppointmentRepeat {
    /** Segunda a sexta. */
    WEEKDAYS,
    WEEKLY,
    BIWEEKLY,
    /** Mesmo dia do mês; se o mês não tem o dia (31), cai no último. */
    MONTHLY;

    /** Datas das repetições depois da primeira (que não entra) até {@code until}, inclusive. */
    public List<LocalDate> datesAfter(LocalDate first, LocalDate until) {
        return Stream.iterate(1, step -> step + 1)
                .map(step -> dateAt(first, step))
                .takeWhile(date -> !date.isAfter(until))
                .filter(date -> this != WEEKDAYS || isWeekday(date))
                .toList();
    }

    /** Sempre a partir da primeira data: assim o dia 31 volta a ser 31 depois de um mês curto. */
    private LocalDate dateAt(LocalDate first, int step) {
        return switch (this) {
            case WEEKDAYS -> first.plusDays(step);
            case WEEKLY -> first.plusWeeks(step);
            case BIWEEKLY -> first.plusWeeks(2L * step);
            case MONTHLY -> first.plusMonths(step);
        };
    }

    private static boolean isWeekday(LocalDate date) {
        return date.getDayOfWeek() != DayOfWeek.SATURDAY && date.getDayOfWeek() != DayOfWeek.SUNDAY;
    }
}

package br.com.aurora.scheduling.web;

import br.com.aurora.scheduling.application.AppointmentDetails;
import java.time.format.DateTimeFormatter;
import java.util.UUID;

/** Horários como texto "2026-09-28T09:00", como nas sessões. */
public record AppointmentResponse(UUID id, String title, String startsAt, String endsAt) {

    private static final DateTimeFormatter LOCAL_DATE_TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm");

    static AppointmentResponse from(AppointmentDetails details) {
        return new AppointmentResponse(details.id(), details.title(),
                LOCAL_DATE_TIME.format(details.startsAt()), LOCAL_DATE_TIME.format(details.endsAt()));
    }
}

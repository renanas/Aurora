package br.com.aurora.scheduling.application;

import br.com.aurora.scheduling.domain.Appointment;
import java.time.LocalDateTime;
import java.util.UUID;

public record AppointmentDetails(UUID id, String title, LocalDateTime startsAt, LocalDateTime endsAt) {

    static AppointmentDetails from(Appointment appointment) {
        return new AppointmentDetails(
                appointment.getId(), appointment.getTitle(), appointment.getStartsAt(), appointment.endsAt());
    }
}

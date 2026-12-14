package br.com.aurora.scheduling.application;

import br.com.aurora.scheduling.domain.Appointment;
import br.com.aurora.scheduling.persistence.AppointmentRepository;
import br.com.aurora.shared.error.BusinessRuleException;
import br.com.aurora.shared.error.NotFoundException;
import br.com.aurora.shared.security.CurrentPsychologist;
import br.com.aurora.shared.time.SystemConstants;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Compromissos da psicóloga. Não avisam sobreposição com sessões: ela mesma marca o compromisso
 * sabendo da agenda, e a grade mostra os dois lado a lado.
 */
@Service
public class AppointmentService {

    private final AppointmentRepository appointments;
    private final Clock clock;
    private final CurrentPsychologist current;

    public AppointmentService(AppointmentRepository appointments, Clock clock, CurrentPsychologist current) {
        this.appointments = appointments;
        this.clock = clock;
        this.current = current;
    }

    /** Compromissos dos dias de {@code from} a {@code to}, inclusive (mesmo limite da agenda). */
    @Transactional(readOnly = true)
    public List<AppointmentDetails> list(LocalDate from, LocalDate to) {
        long days = ChronoUnit.DAYS.between(from, to) + 1;
        if (days < 1 || days > SystemConstants.MAX_AGENDA_RANGE_DAYS) {
            throw new BusinessRuleException("INVALID_DATE_RANGE",
                    "O período deve ter de 1 a " + SystemConstants.MAX_AGENDA_RANGE_DAYS + " dias.");
        }
        return appointments.findInRange(current.id(), from.atStartOfDay(), to.plusDays(1).atStartOfDay())
                .stream().map(AppointmentDetails::from).toList();
    }

    @Transactional
    public AppointmentDetails create(String title, LocalDateTime startsAt, LocalDateTime endsAt) {
        Appointment appointment = Appointment.create(current.id(), title, startsAt, endsAt, now());
        return AppointmentDetails.from(appointments.save(appointment));
    }

    @Transactional
    public AppointmentDetails update(UUID id, String title, LocalDateTime startsAt, LocalDateTime endsAt) {
        Appointment appointment = load(id);
        appointment.change(title, startsAt, endsAt, now());
        return AppointmentDetails.from(appointment);
    }

    @Transactional
    public void delete(UUID id) {
        appointments.delete(load(id));
    }

    private Appointment load(UUID id) {
        return appointments.findByIdAndPsychologistId(id, current.id())
                .orElseThrow(() -> new NotFoundException("Compromisso", id));
    }

    private Instant now() {
        return Instant.now(clock);
    }
}

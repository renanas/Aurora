package br.com.aurora.scheduling.application;

import br.com.aurora.scheduling.domain.Appointment;
import br.com.aurora.scheduling.domain.AppointmentRepeat;
import br.com.aurora.scheduling.persistence.AppointmentRepository;
import br.com.aurora.shared.error.BusinessRuleException;
import br.com.aurora.shared.error.NotFoundException;
import br.com.aurora.shared.security.CurrentPsychologist;
import br.com.aurora.shared.time.SystemConstants;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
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

    /** Até quanto tempo à frente um compromisso recorrente é criado. */
    private static final int MAX_REPEAT_YEARS = 2;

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

    /** Cria o compromisso e, se ele se repete, as repetições. Devolve o primeiro. */
    @Transactional
    public AppointmentDetails create(AppointmentInput input) {
        Appointment appointment = appointments.save(
                Appointment.create(current.id(), input.title(), input.startsAt(), input.endsAt(), now()));
        createRepetitions(appointment, input);
        return AppointmentDetails.from(appointment);
    }

    /**
     * Altera um compromisso ou, com {@code following}, ele e os próximos da série: todos recebem o nome e o
     * horário novos e andam o mesmo número de dias que este andou.
     */
    @Transactional
    public AppointmentDetails update(UUID id, AppointmentInput input, boolean following) {
        Appointment appointment = load(id);
        long shiftDays = ChronoUnit.DAYS.between(appointment.getStartsAt().toLocalDate(),
                input.startsAt().toLocalDate());
        List<Appointment> others = following ? followingOthers(appointment) : List.of();
        appointment.change(input.title(), input.startsAt(), input.endsAt(), now());
        for (Appointment other : others) {
            LocalDate date = other.getStartsAt().toLocalDate().plusDays(shiftDays);
            other.change(input.title(), date.atTime(input.startsAt().toLocalTime()),
                    date.atTime(input.endsAt().toLocalTime()), now());
        }
        createRepetitions(appointment, input);
        return AppointmentDetails.from(appointment);
    }

    /** Apaga um compromisso ou, com {@code following}, ele e os próximos da série. */
    @Transactional
    public void delete(UUID id, boolean following) {
        Appointment appointment = load(id);
        if (following) {
            appointments.deleteAll(followingOthers(appointment));
        }
        appointments.delete(appointment);
    }

    private void createRepetitions(Appointment first, AppointmentInput input) {
        if (input.repeat() == null) {
            return;
        }
        LocalDate firstDate = input.startsAt().toLocalDate();
        LocalDate until = input.repeatUntil();
        if (until == null || until.isAfter(firstDate.plusYears(MAX_REPEAT_YEARS))) {
            throw new BusinessRuleException("INVALID_REPEAT_UNTIL",
                    "Escolha até quando repetir, no máximo " + MAX_REPEAT_YEARS + " anos à frente.");
        }
        List<LocalDate> dates = AppointmentRepeat.valueOf(input.repeat()).datesAfter(firstDate, until);
        if (dates.isEmpty()) {
            throw new BusinessRuleException("REPEAT_WITHOUT_DATES",
                    "Até essa data o compromisso não se repete nenhuma vez.");
        }
        UUID seriesId = UUID.randomUUID();
        first.joinSeries(seriesId);
        appointments.saveAll(dates.stream().map(date -> {
            Appointment repetition = Appointment.create(current.id(), input.title(),
                    date.atTime(input.startsAt().toLocalTime()), date.atTime(input.endsAt().toLocalTime()), now());
            repetition.joinSeries(seriesId);
            return repetition;
        }).toList());
    }

    private List<Appointment> followingOthers(Appointment appointment) {
        if (appointment.getSeriesId() == null) {
            return List.of();
        }
        return appointments.findSeriesFrom(current.id(), appointment.getSeriesId(), appointment.getStartsAt())
                .stream().filter(other -> !other.getId().equals(appointment.getId())).toList();
    }

    private Appointment load(UUID id) {
        return appointments.findByIdAndPsychologistId(id, current.id())
                .orElseThrow(() -> new NotFoundException("Compromisso", id));
    }

    private Instant now() {
        return Instant.now(clock);
    }
}

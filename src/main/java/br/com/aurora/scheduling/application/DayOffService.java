package br.com.aurora.scheduling.application;

import br.com.aurora.scheduling.domain.DayOff;
import br.com.aurora.scheduling.persistence.DayOffRepository;
import br.com.aurora.shared.error.BusinessRuleException;
import br.com.aurora.shared.security.CurrentPsychologist;
import br.com.aurora.shared.time.SystemConstants;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Dias em que a psicóloga não atende. Marcar não mexe nas sessões do dia: ela decide o que fazer com
 * cada paciente. Enquanto isso, elas não são concluídas sozinhas (ver completeEndedBefore).
 */
@Service
public class DayOffService {

    private final DayOffRepository daysOff;
    private final CurrentPsychologist current;

    public DayOffService(DayOffRepository daysOff, CurrentPsychologist current) {
        this.daysOff = daysOff;
        this.current = current;
    }

    /** Dias marcados de {@code from} a {@code to}, inclusive (mesmo limite da agenda). */
    @Transactional(readOnly = true)
    public List<LocalDate> list(LocalDate from, LocalDate to) {
        long days = ChronoUnit.DAYS.between(from, to) + 1;
        if (days < 1 || days > SystemConstants.MAX_AGENDA_RANGE_DAYS) {
            throw new BusinessRuleException("INVALID_DATE_RANGE",
                    "O período deve ter de 1 a " + SystemConstants.MAX_AGENDA_RANGE_DAYS + " dias.");
        }
        return daysOff.findInRange(current.id(), from, to).stream().map(DayOff::getDay).toList();
    }

    @Transactional
    public void mark(LocalDate day) {
        daysOff.mark(current.id(), day);
    }

    @Transactional
    public void unmark(LocalDate day) {
        daysOff.unmark(current.id(), day);
    }
}

package br.com.aurora.scheduling.domain;

import br.com.aurora.shared.error.BusinessRuleException;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.Objects;
import java.util.UUID;

/**
 * Compromisso da psicóloga que não é sessão (supervisão, curso, médico...). Sem paciente e sem valor:
 * só ocupa um horário na agenda. Começa e termina no mesmo dia (até 23:59), para caber na coluna do dia.
 */
@Entity
@Table(name = "appointment")
public class Appointment {

    public static final int MAX_TITLE_LENGTH = 120;
    public static final int MIN_DURATION_MINUTES = 5;

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "psychologist_id", nullable = false, updatable = false)
    private UUID psychologistId;

    @Column(nullable = false)
    private String title;

    @Column(name = "starts_at", nullable = false)
    private LocalDateTime startsAt;

    @Column(name = "duration_minutes", nullable = false)
    private short durationMinutes;

    /** Liga as repetições de um compromisso recorrente; nulo = compromisso único. */
    @Column(name = "series_id")
    private UUID seriesId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    private long version;

    protected Appointment() {
    }

    public static Appointment create(UUID psychologistId, String title, LocalDateTime startsAt,
            LocalDateTime endsAt, Instant now) {
        Appointment appointment = new Appointment();
        appointment.psychologistId = Objects.requireNonNull(psychologistId, "psychologistId");
        appointment.apply(title, startsAt, endsAt);
        appointment.createdAt = now;
        appointment.updatedAt = now;
        return appointment;
    }

    /** Troca título e horário de uma vez (editar no painel ou arrastar na agenda). */
    public void change(String newTitle, LocalDateTime newStart, LocalDateTime newEnd, Instant now) {
        apply(newTitle, newStart, newEnd);
        updatedAt = now;
    }

    /** Passa a fazer parte de uma série. Quem já é de uma não troca. */
    public void joinSeries(UUID newSeriesId) {
        if (seriesId != null) {
            throw new BusinessRuleException("APPOINTMENT_ALREADY_REPEATS", "Este compromisso já se repete.");
        }
        seriesId = Objects.requireNonNull(newSeriesId, "newSeriesId");
    }

    private void apply(String newTitle, LocalDateTime newStart, LocalDateTime newEnd) {
        String trimmedTitle = newTitle == null ? "" : newTitle.strip();
        if (trimmedTitle.isEmpty() || trimmedTitle.length() > MAX_TITLE_LENGTH) {
            throw new BusinessRuleException("INVALID_APPOINTMENT_TITLE",
                    "Dê um nome ao compromisso, com até " + MAX_TITLE_LENGTH + " caracteres.");
        }
        if (!newEnd.isAfter(newStart.plusMinutes(MIN_DURATION_MINUTES - 1))) {
            throw new BusinessRuleException("INVALID_APPOINTMENT_TIME",
                    "O fim do compromisso precisa ser pelo menos " + MIN_DURATION_MINUTES
                            + " minutos depois do início.");
        }
        if (!newEnd.toLocalDate().equals(newStart.toLocalDate())) {
            throw new BusinessRuleException("INVALID_APPOINTMENT_TIME",
                    "O compromisso precisa começar e terminar no mesmo dia.");
        }
        title = trimmedTitle;
        startsAt = newStart;
        durationMinutes = (short) Duration.between(newStart, newEnd).toMinutes();
    }

    public LocalDateTime endsAt() {
        return startsAt.plusMinutes(durationMinutes);
    }

    public UUID getId() {
        return id;
    }

    public UUID getPsychologistId() {
        return psychologistId;
    }

    public UUID getSeriesId() {
        return seriesId;
    }

    public String getTitle() {
        return title;
    }

    public LocalDateTime getStartsAt() {
        return startsAt;
    }

    public int getDurationMinutes() {
        return durationMinutes;
    }
}

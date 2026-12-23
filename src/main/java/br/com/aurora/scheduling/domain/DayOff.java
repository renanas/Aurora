package br.com.aurora.scheduling.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.io.Serializable;
import java.time.LocalDate;
import java.util.UUID;

/** Dia em que a psicóloga não atende. A linha existir é a marcação; desmarcar é apagar. */
@Entity
@Table(name = "day_off")
public class DayOff {

    @Embeddable
    public record Key(
            @Column(name = "psychologist_id") UUID psychologistId,
            @Column(name = "day") LocalDate day) implements Serializable {
    }

    @EmbeddedId
    private Key key;

    protected DayOff() {
    }

    public LocalDate getDay() {
        return key.day();
    }
}

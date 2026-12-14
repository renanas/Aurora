package br.com.aurora.scheduling.persistence;

import br.com.aurora.scheduling.domain.Appointment;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AppointmentRepository extends JpaRepository<Appointment, UUID> {

    /** Compromisso só da psicóloga dada: de outra, é como se não existisse. */
    Optional<Appointment> findByIdAndPsychologistId(UUID id, UUID psychologistId);

    /** Compromissos da psicóloga que começam em [from, to), em ordem de horário. */
    @Query("""
            select a from Appointment a
            where a.psychologistId = :psychologistId
              and a.startsAt >= :from
              and a.startsAt < :to
            order by a.startsAt
            """)
    List<Appointment> findInRange(@Param("psychologistId") UUID psychologistId,
            @Param("from") LocalDateTime from, @Param("to") LocalDateTime to);
}

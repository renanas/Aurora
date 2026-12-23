package br.com.aurora.scheduling.persistence;

import br.com.aurora.scheduling.domain.PaymentStatus;
import br.com.aurora.scheduling.domain.SessionStatus;
import br.com.aurora.scheduling.domain.TherapySession;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

public interface TherapySessionRepository extends JpaRepository<TherapySession, UUID> {

    /** Sessão só da psicóloga dada: de outra, é como se não existisse. */
    Optional<TherapySession> findByIdAndPsychologistId(UUID id, UUID psychologistId);

    /** Sessões da psicóloga que começam em [from, to). Toda leitura da agenda passa por aqui, sempre com a dona. */
    @Query("""
            select s from TherapySession s
            where s.psychologistId = :psychologistId
              and s.startsAt >= :from
              and s.startsAt < :to
            order by s.startsAt
            """)
    List<TherapySession> findInRange(@Param("psychologistId") UUID psychologistId,
            @Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    /** Várias sessões pelo id, só da psicóloga dada. */
    List<TherapySession> findByIdInAndPsychologistId(Collection<UUID> ids, UUID psychologistId);

    /**
     * Conclui as sessões AGENDADAS que já terminaram (de todas as psicólogas): quem não foi cancelada,
     * reagendada nem marcada como falta, aconteceu. Ficam de fora as dos dias sem atendimento: não
     * aconteceram, e concluídas entrariam nos ganhos. ends_at é calculado pelo banco.
     */
    @Transactional
    @Modifying
    @Query(value = """
            update therapy_session
            set status = 'COMPLETED', updated_at = :now, version = version + 1
            where status = 'SCHEDULED'
              and ends_at <= :wallClock
              and not exists (
                  select 1 from day_off
                  where day_off.psychologist_id = therapy_session.psychologist_id
                    and day_off.day = cast(therapy_session.starts_at as date))
            """, nativeQuery = true)
    int completeEndedBefore(@Param("wallClock") LocalDateTime wallClock, @Param("now") Instant now);

    long countByRecurrenceId(UUID recurrenceId);

    /** O reagendamento vigente (não cancelado) de uma sessão original, se houver. */
    Optional<TherapySession> findFirstByRescheduledFromIdAndStatusNot(UUID originalId, SessionStatus status);

    @Query("""
            select s.occurrenceDate from TherapySession s
            where s.recurrenceId = :recurrenceId
              and s.occurrenceDate between :fromDate and :toDate
            """)
    List<LocalDate> findOccurrenceDates(@Param("recurrenceId") UUID recurrenceId,
            @Param("fromDate") LocalDate fromDate, @Param("toDate") LocalDate toDate);

    /** Candidatas a serem apagadas ao trocar/encerrar uma recorrência (o horário original é conferido em Java). */
    @Query("""
            select s from TherapySession s
            where s.recurrenceId = :recurrenceId
              and s.occurrenceDate >= :fromDate
              and s.startsAt > :after
              and s.status = :status
              and s.paymentStatus = :paymentStatus
            """)
    List<TherapySession> findFutureUntouched(@Param("recurrenceId") UUID recurrenceId,
            @Param("fromDate") LocalDate fromDate, @Param("after") LocalDateTime after,
            @Param("status") SessionStatus status, @Param("paymentStatus") PaymentStatus paymentStatus);

    /** Sessões futuras de um paciente cujo valor acompanha o valor do paciente. */
    @Query("""
            select s from TherapySession s
            where s.patientId = :patientId
              and s.startsAt > :after
              and s.status in :statuses
              and s.paymentStatus = :paymentStatus
            """)
    List<TherapySession> findPriceUpdatable(@Param("patientId") UUID patientId,
            @Param("after") LocalDateTime after, @Param("statuses") List<SessionStatus> statuses,
            @Param("paymentStatus") PaymentStatus paymentStatus);
}

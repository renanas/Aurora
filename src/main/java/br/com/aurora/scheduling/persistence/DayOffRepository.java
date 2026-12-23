package br.com.aurora.scheduling.persistence;

import br.com.aurora.scheduling.domain.DayOff;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface DayOffRepository extends JpaRepository<DayOff, DayOff.Key> {

    /** Dias sem atendimento da psicóloga, de from a to (inclusive). */
    @Query("""
            select d from DayOff d
            where d.key.psychologistId = :psychologistId
              and d.key.day between :from and :to
            order by d.key.day
            """)
    List<DayOff> findInRange(@Param("psychologistId") UUID psychologistId,
            @Param("from") LocalDate from, @Param("to") LocalDate to);

    /** Marca o dia; marcar de novo (toque duplo) não faz nada. */
    @Modifying
    @Query(value = """
            insert into day_off (psychologist_id, day) values (:psychologistId, :day)
            on conflict do nothing
            """, nativeQuery = true)
    void mark(@Param("psychologistId") UUID psychologistId, @Param("day") LocalDate day);

    /** Desmarca o dia; se não estava marcado, não faz nada. */
    @Modifying
    @Query("delete from DayOff d where d.key.psychologistId = :psychologistId and d.key.day = :day")
    void unmark(@Param("psychologistId") UUID psychologistId, @Param("day") LocalDate day);
}

package br.com.aurora.scheduling.application;

import static org.assertj.core.api.Assertions.assertThat;

import br.com.aurora.TestcontainersConfig;
import br.com.aurora.scheduling.persistence.TherapySessionRepository;
import br.com.aurora.shared.time.SystemConstants;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

/** Sessão agendada que já terminou vira realizada; as outras ficam como estão. */
@SpringBootTest
@Import(TestcontainersConfig.class)
@Transactional
class SessionAutoCompleteJobTest {

    private static final String OWNER = "00000000-0000-0000-0000-00000000c0c0";
    /** "Agora" do teste: 10:00 de 28/09/2026 em Brasília. */
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 9, 28, 10, 0);

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    TherapySessionRepository sessions;

    private UUID patientId;

    @BeforeEach
    void createOwnerAndPatient() {
        jdbc.update("INSERT INTO app_user (id, email, password_hash, display_name, role) "
                + "VALUES ('" + OWNER + "', 'job@aurora.test', 'hash', 'Dona', 'PSYCHOLOGIST')");
        patientId = jdbc.queryForObject(
                "INSERT INTO patient (psychologist_id, name, whatsapp, session_price) "
                        + "VALUES ('" + OWNER + "', 'Maria', '5511999998888', 180) RETURNING id",
                UUID.class);
    }

    private UUID session(String startsAt, String status) {
        String cancellation = "CANCELLED".equals(status) ? "'EARLY'" : "NULL";
        return jdbc.queryForObject(
                "INSERT INTO therapy_session (psychologist_id, patient_id, starts_at, amount, status, cancellation_type) "
                        + "VALUES ('" + OWNER + "', ?, ?::timestamp, 180, ?, " + cancellation + ") RETURNING id",
                UUID.class, patientId, startsAt, status);
    }

    private String statusOf(UUID id) {
        return jdbc.queryForObject("SELECT status FROM therapy_session WHERE id = ?", String.class, id);
    }

    @Test
    @DisplayName("agendada que já terminou vira REALIZADA; em andamento, futura, falta e cancelada ficam")
    void completesOnlyEndedScheduledSessions() {
        UUID endedYesterday = session("2026-09-27 15:00", "SCHEDULED");
        UUID endedRightNow = session("2026-09-28 09:10", "SCHEDULED");
        UUID inProgress = session("2026-09-28 09:30", "SCHEDULED");
        UUID later = session("2026-09-28 14:00", "SCHEDULED");
        UUID noShow = session("2026-09-27 16:00", "NO_SHOW");
        UUID cancelled = session("2026-09-27 17:00", "CANCELLED");

        Clock clock = Clock.fixed(NOW.atZone(SystemConstants.ZONE).toInstant(), SystemConstants.ZONE);
        new SessionAutoCompleteJob(sessions, clock).run();

        assertThat(statusOf(endedYesterday)).isEqualTo("COMPLETED");
        assertThat(statusOf(endedRightNow)).isEqualTo("COMPLETED");
        assertThat(statusOf(inProgress)).isEqualTo("SCHEDULED");
        assertThat(statusOf(later)).isEqualTo("SCHEDULED");
        assertThat(statusOf(noShow)).isEqualTo("NO_SHOW");
        assertThat(statusOf(cancelled)).isEqualTo("CANCELLED");
    }

    @Test
    @DisplayName("sessão num dia sem atendimento não é concluída sozinha (não entra nos ganhos)")
    void skipsDaysOff() {
        jdbc.update("INSERT INTO day_off (psychologist_id, day) VALUES ('" + OWNER + "', '2026-09-27')");
        UUID onDayOff = session("2026-09-27 15:00", "SCHEDULED");
        UUID onWorkday = session("2026-09-26 15:00", "SCHEDULED");

        Clock clock = Clock.fixed(NOW.atZone(SystemConstants.ZONE).toInstant(), SystemConstants.ZONE);
        new SessionAutoCompleteJob(sessions, clock).run();

        assertThat(statusOf(onDayOff)).isEqualTo("SCHEDULED");
        assertThat(statusOf(onWorkday)).isEqualTo("COMPLETED");
    }
}

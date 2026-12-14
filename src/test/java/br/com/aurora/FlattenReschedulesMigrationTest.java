package br.com.aurora;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.UUID;
import javax.sql.DataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceUtils;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.springframework.transaction.annotation.Transactional;

/**
 * A V8 limpa as sobras do reagendamento antigo. Aqui os dados antigos são montados à mão e o script
 * roda de novo, dentro da transação do teste (revertida no final).
 */
@SpringBootTest
@Import(TestcontainersConfig.class)
@Transactional
class FlattenReschedulesMigrationTest {

    private static final String OWNER = "00000000-0000-0000-0000-00000000b0b0";

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    DataSource dataSource;

    private UUID patientId;

    @BeforeEach
    void createOwnerAndPatient() {
        jdbc.update("INSERT INTO app_user (id, email, password_hash, display_name, role) "
                + "VALUES ('" + OWNER + "', 'v8@aurora.test', 'hash', 'Dona', 'PSYCHOLOGIST')");
        patientId = jdbc.queryForObject(
                "INSERT INTO patient (psychologist_id, name, whatsapp, session_price) "
                        + "VALUES ('" + OWNER + "', 'Maria', '5511999998888', 180) RETURNING id",
                UUID.class);
    }

    private UUID session(String startsAt, UUID fromId, String status, String paymentStatus) {
        String cancellation = "CANCELLED".equals(status) ? "'EARLY'" : "NULL";
        return jdbc.queryForObject(
                "INSERT INTO therapy_session (psychologist_id, patient_id, starts_at, amount, rescheduled_from_id, "
                        + "status, cancellation_type, payment_status, paid_at) VALUES ('" + OWNER + "', ?, ?::timestamp, 180, ?, ?, "
                        + cancellation + ", ?, " + ("PAID".equals(paymentStatus) ? "now()" : "NULL") + ") RETURNING id",
                UUID.class, patientId, startsAt, fromId, status, paymentStatus);
    }

    private void runMigration() {
        ScriptUtils.executeSqlScript(DataSourceUtils.getConnection(dataSource),
                new ClassPathResource("db/migration/V8__flatten_reschedules.sql"));
    }

    private boolean exists(UUID id) {
        Integer count = jdbc.queryForObject("SELECT count(*) FROM therapy_session WHERE id = ?", Integer.class, id);
        return count != null && count == 1;
    }

    private UUID fromIdOf(UUID id) {
        return jdbc.queryForObject("SELECT rescheduled_from_id FROM therapy_session WHERE id = ?", UUID.class, id);
    }

    @Test
    @DisplayName("cadeia original -> reagendada -> reagendada -> atual vira original -> atual, com o pagamento intacto")
    void flattensChains() {
        UUID original = session("2026-09-28 09:00", null, "RESCHEDULED", "PENDING");
        UUID firstMove = session("2026-09-28 10:00", original, "RESCHEDULED", "PENDING");
        UUID secondMove = session("2026-09-28 11:00", firstMove, "RESCHEDULED", "PENDING");
        UUID current = session("2026-09-28 12:00", secondMove, "SCHEDULED", "PAID");

        runMigration();

        assertThat(exists(original)).isTrue();
        assertThat(exists(firstMove)).isFalse();
        assertThat(exists(secondMove)).isFalse();
        assertThat(fromIdOf(current)).isEqualTo(original);
        assertThat(jdbc.queryForObject("SELECT payment_status FROM therapy_session WHERE id = ?", String.class, current))
                .isEqualTo("PAID");
    }

    @Test
    @DisplayName("cadeia que voltou para o horário fixo: a original volta a AGENDADA com o pagamento e as outras somem")
    void chainBackToTheFixedTimeIsUndone() {
        UUID original = session("2026-10-01 09:00", null, "RESCHEDULED", "PENDING");
        UUID firstMove = session("2026-10-02 09:00", original, "RESCHEDULED", "PENDING");
        UUID backHome = session("2026-10-01 09:00", firstMove, "SCHEDULED", "PAID");

        runMigration();

        assertThat(exists(firstMove)).isFalse();
        assertThat(exists(backHome)).isFalse();
        assertThat(jdbc.queryForObject("SELECT status || '/' || payment_status FROM therapy_session WHERE id = ?",
                String.class, original)).isEqualTo("SCHEDULED/PAID");
    }

    @Test
    @DisplayName("sessão nova cancelada por desfazer é apagada; reagendamento simples e sessão comum ficam")
    void removesUndoneReplacements() {
        UUID backInPlace = session("2026-09-29 09:00", null, "SCHEDULED", "PENDING");
        UUID undone = session("2026-09-29 15:00", backInPlace, "CANCELLED", "PENDING");
        UUID moved = session("2026-09-30 09:00", null, "RESCHEDULED", "PENDING");
        UUID replacement = session("2026-09-30 15:00", moved, "SCHEDULED", "PENDING");

        runMigration();

        assertThat(exists(backInPlace)).isTrue();
        assertThat(exists(undone)).isFalse();
        assertThat(exists(moved)).isTrue();
        assertThat(fromIdOf(replacement)).isEqualTo(moved);
    }
}

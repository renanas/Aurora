package br.com.aurora.scheduling.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.aurora.TestPsychologistConfig;
import br.com.aurora.TestPsychologists;
import br.com.aurora.TestcontainersConfig;
import br.com.aurora.shared.error.RequestIdFilter;
import com.jayway.jsonpath.JsonPath;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

/** Compromissos (o que não é sessão) contra PostgreSQL real. */
@SpringBootTest
@Import({TestcontainersConfig.class, TestPsychologistConfig.class})
class AppointmentApiTest {

    @Autowired
    WebApplicationContext context;
    @Autowired
    JdbcTemplate jdbc;
    @Autowired
    TestPsychologists psychologists;

    MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(new RequestIdFilter()).build();
        jdbc.update("DELETE FROM appointment");
    }

    @AfterEach
    void tearDown() {
        psychologists.reset();
        jdbc.update("DELETE FROM appointment");
    }

    private ResultActions send(MockHttpServletRequestBuilder request, String title, String startsAt, String endsAt)
            throws Exception {
        return mvc.perform(request.contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"" + title + "\",\"startsAt\":\"" + startsAt + "\",\"endsAt\":\"" + endsAt
                        + "\"}"));
    }

    private String create(String title, String startsAt, String endsAt) throws Exception {
        String body = send(post("/api/appointments"), title, startsAt, endsAt)
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        return JsonPath.read(body, "$.id");
    }

    @Test
    @DisplayName("criar, listar na semana, editar e apagar")
    void lifecycle() throws Exception {
        String id = create("  Supervisão  ", "2026-12-16T14:00", "2026-12-16T15:30");
        create("Fora da semana", "2026-12-28T09:00", "2026-12-28T10:00");

        mvc.perform(get("/api/appointments?from=2026-12-14&to=2026-12-20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(id))
                .andExpect(jsonPath("$[0].title").value("Supervisão"))
                .andExpect(jsonPath("$[0].startsAt").value("2026-12-16T14:00"))
                .andExpect(jsonPath("$[0].endsAt").value("2026-12-16T15:30"));

        send(put("/api/appointments/" + id), "Supervisão em grupo", "2026-12-17T10:00", "2026-12-17T11:00")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Supervisão em grupo"))
                .andExpect(jsonPath("$.startsAt").value("2026-12-17T10:00"))
                .andExpect(jsonPath("$.endsAt").value("2026-12-17T11:00"));

        mvc.perform(delete("/api/appointments/" + id)).andExpect(status().isNoContent());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM appointment WHERE id = ?", Integer.class,
                UUID.fromString(id))).isZero();
    }

    @Test
    @DisplayName("fim antes do início, menos de 5 minutos ou em outro dia: 422 e nada é gravado")
    void invalidTimes() throws Exception {
        send(post("/api/appointments"), "Curso", "2026-12-16T14:00", "2026-12-16T13:00")
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("INVALID_APPOINTMENT_TIME"));
        send(post("/api/appointments"), "Curso", "2026-12-16T14:00", "2026-12-16T14:04")
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("INVALID_APPOINTMENT_TIME"));
        send(post("/api/appointments"), "Curso", "2026-12-16T22:00", "2026-12-17T01:00")
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("INVALID_APPOINTMENT_TIME"));
        send(post("/api/appointments"), "   ", "2026-12-16T14:00", "2026-12-16T15:00")
                .andExpect(status().is4xxClientError());

        assertThat(jdbc.queryForObject("SELECT count(*) FROM appointment", Integer.class)).isZero();
    }

    /** Cria uma série semanal de 4 quartas (16/12 a 06/01), das 14:00 às 15:00, e devolve o id da primeira. */
    private String createWeeklySeries() throws Exception {
        String body = mvc.perform(post("/api/appointments").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title":"Supervisão","startsAt":"2026-12-16T14:00","endsAt":"2026-12-16T15:00",
                                 "repeat":"WEEKLY","repeatUntil":"2027-01-06"}"""))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.seriesId").isNotEmpty())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        return JsonPath.read(body, "$.id");
    }

    private List<String> allStarts() {
        return jdbc.queryForList(
                "SELECT to_char(starts_at, 'YYYY-MM-DD HH24:MI') FROM appointment ORDER BY starts_at", String.class);
    }

    private String idAt(String startsAt) {
        return jdbc.queryForObject("SELECT id::text FROM appointment WHERE starts_at = ?::timestamp", String.class,
                startsAt);
    }

    @Test
    @DisplayName("recorrente: cria até a data final, inclusive")
    void createsSeries() throws Exception {
        createWeeklySeries();
        assertThat(allStarts()).containsExactly(
                "2026-12-16 14:00", "2026-12-23 14:00", "2026-12-30 14:00", "2027-01-06 14:00");
        assertThat(jdbc.queryForObject("SELECT count(DISTINCT series_id) FROM appointment", Integer.class)).isOne();
    }

    @Test
    @DisplayName("recorrente: alterar só um não mexe nos outros; com following, os próximos andam junto")
    void updatesOneOrFollowing() throws Exception {
        createWeeklySeries();
        send(put("/api/appointments/" + idAt("2026-12-23 14:00")), "Supervisão", "2026-12-23T16:00",
                "2026-12-23T17:00").andExpect(status().isOk());
        assertThat(allStarts()).containsExactly(
                "2026-12-16 14:00", "2026-12-23 16:00", "2026-12-30 14:00", "2027-01-06 14:00");

        send(put("/api/appointments/" + idAt("2026-12-30 14:00") + "?following=true"), "Grupo",
                "2026-12-31T09:00", "2026-12-31T10:30").andExpect(status().isOk());
        assertThat(allStarts()).containsExactly(
                "2026-12-16 14:00", "2026-12-23 16:00", "2026-12-31 09:00", "2027-01-07 09:00");
        assertThat(jdbc.queryForList("SELECT title || duration_minutes FROM appointment ORDER BY starts_at",
                String.class)).containsExactly("Supervisão60", "Supervisão60", "Grupo90", "Grupo90");
    }

    @Test
    @DisplayName("recorrente: apagar só um ou este e os próximos")
    void deletesOneOrFollowing() throws Exception {
        String first = createWeeklySeries();
        mvc.perform(delete("/api/appointments/" + idAt("2026-12-30 14:00") + "?following=true"))
                .andExpect(status().isNoContent());
        assertThat(allStarts()).containsExactly("2026-12-16 14:00", "2026-12-23 14:00");
        mvc.perform(delete("/api/appointments/" + first)).andExpect(status().isNoContent());
        assertThat(allStarts()).containsExactly("2026-12-23 14:00");
    }

    @Test
    @DisplayName("um compromisso único pode passar a se repetir; um que já repete, não de novo")
    void singleBecomesSeries() throws Exception {
        String id = create("Curso", "2026-12-16T14:00", "2026-12-16T15:00");
        String monthly = """
                {"title":"Curso","startsAt":"2026-12-16T14:00","endsAt":"2026-12-16T15:00",
                 "repeat":"MONTHLY","repeatUntil":"2027-02-16"}""";
        mvc.perform(put("/api/appointments/" + id).contentType(MediaType.APPLICATION_JSON).content(monthly))
                .andExpect(status().isOk());
        assertThat(allStarts()).containsExactly("2026-12-16 14:00", "2027-01-16 14:00", "2027-02-16 14:00");

        mvc.perform(put("/api/appointments/" + id).contentType(MediaType.APPLICATION_JSON).content(monthly))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("APPOINTMENT_ALREADY_REPEATS"));
        assertThat(allStarts()).hasSize(3);
    }

    @Test
    @DisplayName("repetição sem data final, longa demais ou sem nenhuma data: 422 e nada é gravado")
    void invalidRepeat() throws Exception {
        String base = """
                {"title":"Curso","startsAt":"2026-12-16T14:00","endsAt":"2026-12-16T15:00","repeat":"WEEKLY\"""";
        for (String until : List.of("", ",\"repeatUntil\":\"2028-12-17\"", ",\"repeatUntil\":\"2026-12-20\"")) {
            mvc.perform(post("/api/appointments").contentType(MediaType.APPLICATION_JSON).content(base + until + "}"))
                    .andExpect(status().isUnprocessableEntity());
        }
        assertThat(allStarts()).isEmpty();
    }

    @Test
    @DisplayName("compromisso de outra psicóloga: não aparece na lista e dá 404 ao editar ou apagar")
    void isolation() throws Exception {
        psychologists.as(psychologists.create("ana@compromissos.test"));
        String anaAppointment = create("Médico", "2026-12-16T14:00", "2026-12-16T15:00");

        psychologists.as(psychologists.create("bia@compromissos.test"));
        mvc.perform(get("/api/appointments?from=2026-12-14&to=2026-12-20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
        send(put("/api/appointments/" + anaAppointment), "Mexido", "2026-12-16T09:00", "2026-12-16T10:00")
                .andExpect(status().isNotFound());
        mvc.perform(delete("/api/appointments/" + anaAppointment)).andExpect(status().isNotFound());

        assertThat(jdbc.queryForObject("SELECT title FROM appointment WHERE id = ?", String.class,
                UUID.fromString(anaAppointment))).isEqualTo("Médico");
    }
}

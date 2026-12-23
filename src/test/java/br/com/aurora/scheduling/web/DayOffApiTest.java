package br.com.aurora.scheduling.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.aurora.TestPsychologistConfig;
import br.com.aurora.TestPsychologists;
import br.com.aurora.TestcontainersConfig;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

/** Dias sem atendimento contra PostgreSQL real. */
@SpringBootTest
@Import({TestcontainersConfig.class, TestPsychologistConfig.class})
class DayOffApiTest {

    private static final String WEEK = "/api/days-off?from=2026-12-21&to=2026-12-27";

    @Autowired
    WebApplicationContext context;
    @Autowired
    JdbcTemplate jdbc;
    @Autowired
    TestPsychologists psychologists;

    MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).build();
        jdbc.update("DELETE FROM day_off");
    }

    @AfterEach
    void tearDown() {
        psychologists.reset();
        jdbc.update("DELETE FROM day_off");
    }

    @Test
    @DisplayName("marcar duas vezes, listar na semana e desmarcar")
    void lifecycle() throws Exception {
        mvc.perform(put("/api/days-off/2026-12-25")).andExpect(status().isNoContent());
        mvc.perform(put("/api/days-off/2026-12-25")).andExpect(status().isNoContent());
        mvc.perform(put("/api/days-off/2027-01-01")).andExpect(status().isNoContent());

        mvc.perform(get(WEEK)).andExpect(status().isOk()).andExpect(content().json("[\"2026-12-25\"]"))
                .andExpect(jsonPath("$.length()").value(1));

        mvc.perform(delete("/api/days-off/2026-12-25")).andExpect(status().isNoContent());
        mvc.perform(delete("/api/days-off/2026-12-25")).andExpect(status().isNoContent());
        mvc.perform(get(WEEK)).andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    @DisplayName("o dia marcado por uma psicóloga não aparece para outra nem é desmarcado por ela")
    void isolation() throws Exception {
        psychologists.as(psychologists.create("ana@folgas.test"));
        mvc.perform(put("/api/days-off/2026-12-25")).andExpect(status().isNoContent());

        psychologists.as(psychologists.create("bia@folgas.test"));
        mvc.perform(get(WEEK)).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(delete("/api/days-off/2026-12-25")).andExpect(status().isNoContent());

        psychologists.as(psychologists.create("ana@folgas.test"));
        mvc.perform(get(WEEK)).andExpect(jsonPath("$.length()").value(1));
    }
}

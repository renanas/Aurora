package br.com.aurora.scheduling.application;

import br.com.aurora.scheduling.persistence.TherapySessionRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Sessão AGENDADA que passou do horário vira REALIZADA sozinha: se não foi cancelada, reagendada
 * nem marcada como falta, ela aconteceu. Roda ao subir o sistema e a cada 5 minutos.
 * Desligável por "aurora.sessions.auto-complete=false" (os testes desligam para controlar o status).
 */
@Component
@ConditionalOnProperty(name = "aurora.sessions.auto-complete", havingValue = "true", matchIfMissing = true)
public class SessionAutoCompleteJob {

    private static final Logger log = LoggerFactory.getLogger(SessionAutoCompleteJob.class);

    private final TherapySessionRepository sessions;
    private final Clock clock;

    public SessionAutoCompleteJob(TherapySessionRepository sessions, Clock clock) {
        this.sessions = sessions;
        this.clock = clock;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void onStartup() {
        run();
    }

    @Scheduled(fixedDelayString = "PT5M", initialDelayString = "PT5M")
    public void everyFiveMinutes() {
        run();
    }

    /** A transação fica no método do repositório (chamada interna não passaria pelo proxy daqui). */
    public void run() {
        int completed = sessions.completeEndedBefore(LocalDateTime.now(clock), Instant.now(clock));
        if (completed > 0) {
            log.info("Sessões concluídas automaticamente: {}", completed);
        }
    }
}

package br.com.aurora.scheduling.web;

import br.com.aurora.scheduling.application.AppointmentService;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Compromissos da psicóloga (o que não é sessão: supervisão, curso, médico...). */
@RestController
@RequestMapping("/api/appointments")
public class AppointmentController {

    private final AppointmentService service;

    public AppointmentController(AppointmentService service) {
        this.service = service;
    }

    /** Compromissos dos dias de "from" a "to" (inclusive), no máximo 100 dias. */
    @GetMapping
    public List<AppointmentResponse> list(
            @RequestParam("from") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam("to") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return service.list(from, to).stream().map(AppointmentResponse::from).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public AppointmentResponse create(@Valid @RequestBody AppointmentRequest request) {
        return AppointmentResponse.from(service.create(request.toInput()));
    }

    /** following = true altera também os próximos da mesma série. */
    @PutMapping("/{id}")
    public AppointmentResponse update(@PathVariable("id") UUID id, @Valid @RequestBody AppointmentRequest request,
            @RequestParam(name = "following", defaultValue = "false") boolean following) {
        return AppointmentResponse.from(service.update(id, request.toInput(), following));
    }

    /** following = true apaga também os próximos da mesma série. */
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable("id") UUID id,
            @RequestParam(name = "following", defaultValue = "false") boolean following) {
        service.delete(id, following);
    }
}

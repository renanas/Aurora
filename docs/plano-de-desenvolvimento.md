# Aurora — Plano de desenvolvimento

> Documento vivo. Cada entrega deste plano vira uma branch `feature/<id>-<nome>` a partir da `develop` e um PR para a `develop`.
> O prompt para desenvolver cada entrega está em [`prompt-desenvolvimento.md`](prompt-desenvolvimento.md).

## 1. Visão

Sistema simples para psicólogos que atendem em consultório particular. Ele cuida de:
- agenda;
- pacientes;
- ganhos;
- prontuário;
- Carnê-Leão.

O diferencial é que **o conteúdo clínico nunca fica guardado nos nossos servidores**. O prontuário e os áudios ficam no Google Drive do próprio psicólogo, ou no aparelho dele.

- **Público inicial:** psicólogos (Brasil, atendimento particular).
- **Expansão possível:** profissões vizinhas, como nutrição e fonoaudiologia, por meio de "perfis de profissão". Convênio e TISS ficam fora de escopo.
- **Meta de negócio:** renda extra, com 30 a 200 clientes pagantes, custo fixo baixo e crescimento orgânico.

## 2. Princípios não negociáveis

Valem para **todas** as entregas. Um PR que viole qualquer um deles não entra.

1. **Conteúdo clínico não é persistido no servidor.** Isso inclui texto de evolução, transcrição, áudio e resposta da IA. Não vai para banco, log, fila, cache, arquivo temporário, mensagem de erro, rastreamento (tracing) nem ferramenta de monitoramento. O servidor só guarda **metadados**, por exemplo "evolução registrada em 19/11 às 18:02 para a sessão X".
2. **Sempre que possível, o conteúdo clínico nem passa pelo servidor.** O PDF é gerado no navegador e o envio ao Drive sai do navegador. O conteúdo só atravessa o servidor quando é inevitável (a IA, que exige a chave secreta) e, nesse caso, fica só em memória durante a requisição.
3. **Isolamento total entre profissionais.** Toda consulta a dados de paciente, sessão, pagamento ou despesa filtra por `psychologist_id` da sessão logada. Recurso de outro profissional responde **404** (nunca 403, para não confirmar que o recurso existe).
4. **Sem porta dos fundos.** Não existe senha mestra, usuário escondido, endpoint de depuração, "modo deus" do administrador nem flag que pule a autenticação. O administrador gerencia **contas**, nunca vê pacientes. O acesso de suporte só acontece com autorização explícita do cliente, por tempo limitado e registrado (ver S4).
5. **Minimização.** Só coletamos o necessário. Para a IA vai o mínimo: sem nome do paciente (pseudonimização), sem dados de identificação.
6. **Consentimento registrado.** Gravação de sessão e uso de IA exigem o consentimento do paciente, registrado na ficha (quem, quando, para quê, revogável).
7. **Falhar fechado.** Na dúvida, nega acesso e não grava. Um erro numa integração (Drive, IA, cobrança) nunca expõe dados e nunca perde o trabalho do usuário sem avisar.
8. **Segredos fora do código.** Chaves e senhas vêm de variáveis de ambiente ou de arquivos fora do git (`.env.*`). Nenhum segredo real em `yml`, teste, log ou commit.
9. **Simplicidade de uso.** O alvo é o iPad, com poucos toques e textos em português claro. Se a esposa do autor se perde, a tela está errada.
10. **Código legível.** Nomes descritivos e nada de variáveis de 1 ou 2 letras (exceto `i`/`j` em `for`). O código fica em inglês; a interface, as mensagens e os comentários, em português.

## 3. Estado atual (develop, nov/2026)

| Área | Já existe |
|---|---|
| Arquitetura | Monólito modular (Java 25, Spring Boot 4.1, Spring Security 7, PostgreSQL 17, Flyway V1–V5) com os módulos `patient`, `scheduling`, `auth` e `shared`. ArchUnit protege as fronteiras. |
| Autenticação | Sessão + cookie CSRF; `SessionAccountFilter` reconfere a conta a cada requisição; limite de tentativas de login; cadastro próprio com aprovação do admin; troca de nome, e-mail e senha. |
| Agenda | Sessões avulsas e recorrentes (semanal/quinzenal), reagendamento, cancelamento (antecipado/tardio), falta, conflito de horário. |
| Pacientes | Nome, WhatsApp, preço da sessão, ativo/inativo; agenda inicial opcional no cadastro. |
| Ganhos | `GET /api/earnings` com as faixas recebido, a receber, previsto e não cobrável; tela `/ganhos`. |
| Frontend | React 19, TanStack Query, Tailwind 4, menu do usuário, Configurações, modo escuro. |
| Operação | "Modo casa" (`scripts/aurora-casa.ps1`): PC de casa, porta 8090 + 4173, banco `aurora-casa` na 5433, HTTP na rede local. |

Lacunas conhecidas que este plano resolve:
- o acesso usa HTTP, sem HTTPS;
- não há verificação em duas etapas;
- o backup existe, mas nunca foi testado;
- não há cópia fora do PC;
- não há log de auditoria;
- falta o CPF do pagador;
- não há despesas.

## 4. Modelo de ameaças (resumo)

| Quem / o quê | O que pode tentar | Defesa principal |
|---|---|---|
| Atacante externo na internet | Adivinhar senha, roubar sessão, explorar falha conhecida, injeção (SQL, XSS) | HTTPS + HSTS, 2FA, limite de tentativas, cookie `HttpOnly`/`Secure`/`SameSite=Strict`, CSRF, consultas parametrizadas (JPA), CSP rígida, dependências atualizadas |
| Outro profissional cadastrado | Ler pacientes alheios trocando IDs na URL (IDOR) | Filtro por `psychologist_id` em toda consulta + 404 + testes automáticos de isolamento para cada endpoint |
| Administrador / o próprio autor | Olhar prontuários "só para ver" | O conteúdo clínico não está no servidor; o admin não tem endpoint de pacientes; o suporte exige autorização do cliente e fica registrado |
| Fornecedor (IA, transcrição, nuvem) | Reter ou usar os dados | Pseudonimização, sem nome; fornecedor com política de não treinar; contrato (DPA); envio do mínimo; função desligável por profissional |
| Aparelho perdido ou roubado (iPad) | Acesso à sessão aberta, rascunhos e downloads | Tempo de sessão, "sair de todos os aparelhos", rascunho local com validade curta, orientação para usar a senha do iPad |
| Backup vazado | Leitura do banco | Backup criptografado (chave fora do backup) + o banco não tem conteúdo clínico |
| Dependência maliciosa ou comprometida (npm/Maven) | Código que rouba dados ou abre porta dos fundos | Versões travadas (lockfile), revisão de atualizações, verificação automática de vulnerabilidades, nada de pacote novo sem justificativa |
| Injeção de prompt (texto ditado manipulando a IA) | Fazer a IA ignorar instruções ou inventar dados | A IA só devolve campos de texto num formato fixo (structured output); cabeçalho e identificação vêm do sistema; revisão humana obrigatória antes do PDF |
| Erro humano do próprio usuário | Apagar paciente, perder rascunho, compartilhar a pasta do Drive | Desativar em vez de apagar, confirmação em ações destrutivas, aviso antes de perder rascunho, checagem de que a pasta não está compartilhada (quando possível) |

## 5. Roadmap

As fases seguem em ordem e as entregas dentro de uma fase podem ser reordenadas. Cada entrega tem objetivo, escopo, segurança, falhas e critérios de aceite. **A Fase 1 é pré-requisito para qualquer pessoa além da esposa do autor usar o sistema.**

### Fase 1 — Fundação de segurança e produção

#### E2 — Hospedagem em produção
- **Objetivo:** tirar o Aurora do PC de casa e colocá-lo num servidor com HTTPS, sem depender de um PC ligado.
- **Escopo:**
  - VPS, de preferência no Brasil, com Docker Compose (app, Postgres e proxy reverso Caddy com certificado automático).
  - Domínio próprio.
  - Usuários do banco separados para migração e para a aplicação (o da aplicação sem DDL), como já previsto no `application.yml`.
  - Segredos via variáveis de ambiente.
  - Deploy por script ou GitHub Actions, com rollback.
  - Migração dos dados do modo casa.
- **Segurança:**
  - Firewall abrindo só as portas 80/443 e SSH (por chave, sem senha, sem root).
  - Postgres sem porta pública.
  - Atualizações automáticas de segurança do sistema operacional.
  - Cabeçalhos: HSTS, CSP rígida (sem `unsafe-inline` no script), `X-Content-Type-Options`, `Referrer-Policy: no-referrer`, `Permissions-Policy` liberando microfone só para a própria origem.
  - `Cache-Control: no-store` em toda a `/api`.
- **Backups:**
  - `pg_dump` diário, criptografado (age ou GPG), enviado a outro provedor e guardado por 30 dias.
  - **Teste de restauração mensal** num banco descartável, documentado.
- **Monitoramento:**
  - Healthcheck externo com alerta por e-mail ou Telegram.
  - Alerta de disco, de certificado vencendo e de backup que falhou.
- **Falhas:**
  - **Deploy quebrado:** o healthcheck falha e o rollback é automático para a imagem anterior.
  - **Migração Flyway falhou:** a aplicação não sobe e a versão anterior continua no ar. Toda migração precisa ser compatível com a versão anterior do código.
  - **Disco cheio:** alerta em 80%.
- **Aceite:**
  - O site abre por HTTPS no iPad.
  - Nota A no SSL Labs.
  - Um backup restaurado com sucesso, conferindo as contagens de registros.
  - Rollback testado.
  - Dados do modo casa migrados e conferidos.

#### S1 — Endurecimento de autenticação e sessão
- **Escopo:**
  - **2FA (TOTP)**: obrigatória para o admin e oferecida (depois obrigatória) para os profissionais, com códigos de recuperação de uso único guardados com hash.
  - **Recuperação de senha por e-mail:** token de uso único, válido por 30 min, guardado como hash e com resposta igual exista ou não o e-mail.
  - **Verificação de e-mail no cadastro.**
  - **Lista de sessões ativas** com "sair de todos os aparelhos".
  - Troca de senha ou de e-mail encerra as outras sessões.
  - Aviso por e-mail de login em aparelho novo, de troca de senha, de troca de e-mail e de 2FA desligada.
- **Segurança:**
  - Senhas com hash forte (bcrypt/argon2, como hoje) e checagem contra senhas vazadas (lista local ou consulta k-anonymity).
  - Limite de tentativas por conta **e** por IP.
  - Tempo constante na comparação de tokens.
  - O e-mail nunca leva dado de paciente.
- **Falhas:**
  - **Serviço de e-mail fora do ar:** o envio vai para fila com novas tentativas e o usuário vê "se não chegar em alguns minutos, tente de novo". Nunca mostrar o link na tela.
  - **Relógio do aparelho errado para o TOTP:** tolerância de ±1 intervalo.
- **Aceite:**
  - Testes cobrem: token expirado, token reutilizado, força bruta bloqueada, sessão antiga derrubada após troca de senha e e-mail inexistente com resposta idêntica.

#### S2 — Auditoria e log seguro
- **Escopo:**
  - Tabela `audit_event` só de inclusão: a aplicação não tem `UPDATE`/`DELETE` nela por permissão do banco. Registra quem, quando, ação, recurso (por ID) e IP truncado.
  - Eventos registrados:
    - login (sucesso e falha);
    - 2FA;
    - troca de senha e de e-mail;
    - aprovação e recusa de conta;
    - acesso de suporte;
    - exportação de dados;
    - exclusão de conta;
    - conexão e desconexão do Drive;
    - registro de evolução (só o metadado).
  - Tela "Atividade da conta" para o próprio usuário.
- **Log da aplicação:**
  - Formato estruturado.
  - **Lista do que pode ser logado** (ID de requisição, rota sem parâmetros sensíveis, status, tempo), e não uma lista do que é proibido.
  - Teste automático que falha se o log contiver padrões de CPF, telefone, e-mail ou texto de campos clínicos.
- **Aceite:**
  - A tentativa de alterar um `audit_event` pelo usuário da aplicação falha no banco.
  - O teste de log limpo passa.

#### S3 — LGPD básica
- **Escopo:**
  - Termos de uso, política de privacidade e contrato de tratamento de dados (DPA). O profissional é o **controlador** dos dados dos pacientes e o Aurora é **operador**. Aceite versionado e registrado.
  - **Exportar meus dados** (JSON/CSV: pacientes, agenda, pagamentos, despesas).
  - **Excluir minha conta:** apagamento real após 30 dias de carência, inclusive nos backups conforme eles vencem.
  - Registro das operações de tratamento.
  - Página de segurança explicando o que guardamos e o que não guardamos.
  - Encarregado (DPO) indicado.
- **Plano de resposta a incidente:**
  - quem faz o quê;
  - como revogar segredos;
  - como avisar os afetados e a ANPD no prazo regulamentar.
- **Aceite:**
  - Exportação e exclusão testadas de ponta a ponta.
  - Os documentos revisados por advogado antes de abrir para outras pessoas.

#### S4 — Suporte sem porta dos fundos
- **Escopo:** o cliente gera em Configurações um "código de suporte" válido por 1 hora, que dá ao suporte **leitura** da agenda e dos cadastros daquela conta, nunca de conteúdo clínico (que, aliás, não existe no servidor).
- **Regras do acesso:**
  - cada acesso fica na auditoria e aparece para o cliente;
  - o cliente pode revogar a qualquer momento;
  - não existe outra forma de o admin ver dados de cliente.
- **Aceite:**
  - Teste confirma que o admin sem código recebe 404 nos dados de pacientes.
  - Teste confirma que o código expirado não funciona.

### Fase 2 — Prontuário sem armazenamento

#### P1 — Evolução escrita + PDF no navegador
- **Fluxo:**
  1. Ela toca na sessão da agenda e escolhe "Escrever evolução". Também dá para começar pela aba "Prontuário" do paciente, escolhendo o dia.
  2. Abre um formulário com os campos do modelo (padrão CFP: demanda/queixa, procedimentos e técnicas, evolução/observações, encaminhamentos e plano).
  3. O ditado é feito pelo microfone do teclado do iPad.
  4. Ela revisa e toca em "Baixar PDF".
- **O PDF é gerado no navegador:** o texto não vai ao servidor. O cabeçalho vem do sistema: nome do profissional, número no conselho, paciente, data e número da sessão.
- **Servidor:** recebe só "evolução registrada" (sessão, data/hora, versão do modelo). A agenda mostra o selo "evolução feita".
- **Modelos:** configuráveis por perfil de profissão, com campos e rótulos. O primeiro é o de psicologia.
- **Número no conselho:** CRP ou equivalente, em Configurações. O PDF não sai sem ele.
- **Rascunho:**
  - fica **só no aparelho** (IndexedDB), apagado ao baixar o PDF ou depois de 24 h;
  - a tela avisa "rascunho guardado só neste aparelho";
  - ao sair da tela com rascunho, pede confirmação.
- **Falhas:**
  - **Aba fechou:** o rascunho local é recuperado.
  - **Falha ao gerar o PDF:** mostra o erro e mantém o texto.
  - **Falha ao marcar no servidor:** o PDF sai mesmo assim, e ela pode tentar marcar de novo, com a mesma chave para não duplicar.
- **Aceite:**
  - Teste (e inspeção de rede) prova que nenhum texto clínico é enviado à API.
  - O PDF tem o cabeçalho correto e o nome de arquivo sem o nome completo do paciente (por exemplo `2026-11-19_evolucao_sessao-12.pdf`).

#### P2 — Google Drive
- **Escopo:**
  - Conectar o Google com o escopo `drive.file`: o Aurora só enxerga os arquivos que ele mesmo cria.
  - O PDF (e depois o áudio) é enviado **direto do navegador** ao Drive, na pasta `Aurora/<identificador do paciente>/`. O identificador do paciente é configurável: iniciais, código ou nome, à escolha do profissional, com aviso.
- **O servidor guarda só:**
  - "Drive conectado: sim/não";
  - o ID da pasta raiz;
  - o e-mail Google, para exibição.

  O token de acesso fica só no navegador, com vida curta. **Decisão em aberto:** pedir reconexão de vez em quando ou guardar o refresh token criptografado no servidor. Recomendação: começar sem guardar.
- **Falhas:**
  - **Token expirado:** pede reconexão sem perder o PDF.
  - **Sem internet ou cota cheia:** oferece o download local.
  - **Pasta apagada pelo usuário:** recria e avisa.
  - **Envio pela metade:** usa upload resumable, ou tenta de novo; nunca marca como enviado antes da confirmação do Google.
- **Segurança:**
  - O app OAuth passa pela verificação do Google (o escopo `drive.file` é o mais simples de aprovar).
  - A CSP libera só os domínios do Google necessários.
- **Aceite:**
  - Desconectar revoga o token.
  - Teste do fluxo com token expirado.

#### P3 — Consentimento do paciente
- **Escopo:**
  - Na ficha do paciente, registros de consentimento para **gravação** e para **IA**: data, versão do termo, como foi obtido (assinado em papel ou aceite digital) e revogação.
  - Modelo de termo (TCLE) para baixar.
  - Os botões de gravar e de usar IA só aparecem com consentimento ativo.
- **Aceite:** com o consentimento revogado, a API recusa a operação (e não só a tela esconde o botão).

#### P4 — Gravação de áudio (sem IA)
- **Pré-requisitos:** HTTPS (E2) e consentimento (P3).
- **Escopo:**
  - Gravar no navegador (MediaRecorder), com pausar, retomar e encerrar, cronômetro e tela sempre acesa (Wake Lock).
  - Pedaços de 30 s salvos no IndexedDB **criptografados** (chave gerada na hora e guardada só em memória enquanto a aba vive). A chave serve para recuperar a gravação se o Safari recarregar a aba sem perdê-la.
  - Ao encerrar, envia ao Drive (P2) ou faz o download, e então apaga os pedaços locais.
- **Servidor:** só a marcação "sessão gravada" com a duração.
- **Online:** no computador, captura do áudio da aba do Meet mais o microfone (getDisplayMedia). No iPad, só sessões presenciais.
- **Falhas:**
  - **Permissão de microfone negada:** explica como liberar no iPad.
  - **Tela bloqueou ou app trocado:** a gravação pausa e avisa ao voltar.
  - **Pouco espaço no aparelho:** avisa antes de começar.
  - **Aba fechada:** na próxima abertura oferece recuperar ou descartar.
  - **Falha no envio ao Drive:** mantém local e tenta de novo.
- **Aceite:**
  - Gravação de 60 min no iPad real, com uma interrupção simulada e recuperação.
  - O áudio nunca passa pelo servidor.

#### P5 — Rascunho com IA a partir do texto ditado
- **Pré-requisitos:** P1, P3 e a conta de API da Anthropic.
- **Fluxo:**
  1. O texto ditado vai ao endpoint `POST /api/clinical-drafts`, que só processa e não grava.
  2. O servidor troca o nome do paciente e os nomes conhecidos por "Paciente".
  3. Chama a API do Claude (SDK Java oficial, modelo configurável, saída estruturada nos campos do modelo).
  4. Devolve os campos para o navegador.
  5. Ela revisa e baixa o PDF (P1).
- **Segurança:**
  - Chave da API só no servidor.
  - O corpo da requisição e da resposta **não aparece em log, em exceção nem em tracing**. Há um filtro específico para essa rota, com teste.
  - Timeout e limite de tamanho do texto.
  - Limite de uso por profissional e por plano.
  - Função desligável por conta e globalmente (feature flag).
  - Fornecedor sem uso dos dados para treino.
- **Falhas:**
  - **IA fora do ar, timeout ou limite de taxa:** mensagem clara e o texto continua na tela; dá para escrever à mão.
  - **Recusa do modelo ou resposta fora do formato:** "não foi possível gerar o rascunho; escreva manualmente".
  - **Crédito da API acabou:** alerta para o admin, e o usuário vê "IA indisponível no momento".
- **Custo:** contador de uso por conta (só números: tokens, quantidade), para cobrança e limite.
- **Aceite:**
  - Teste prova que o nome do paciente não sai na requisição à API (com um cliente falso).
  - Teste de log limpo passa nessa rota.
  - Revisão humana obrigatória: não existe "gerar e baixar" sem passar pela tela de revisão.

#### P6 — Transcrição da sessão gravada (futuro)
- **Fluxo:** o áudio (P4) é transcrito por um fornecedor (a escolher, com DPA e sem treino). A transcrição vai para o P5. O áudio e a transcrição são descartados após o uso.
- **Pré-requisito comercial:** limite de horas por plano, porque o custo é por minuto.
- **Decisão em aberto:** fornecedor, e se o áudio passa pelo servidor ou vai direto do navegador ao fornecedor com um token temporário.

### Fase 3 — Financeiro e fiscal

#### F1 — Pagador e despesas
- **Pagador:**
  - Cadastro de **pagador** por paciente: nome e CPF, com validação dos dígitos. Pode ser outra pessoa, como a mãe que paga a terapia do filho.
  - O CPF é **criptografado na aplicação** e exibido mascarado (`***.456.789-**`).
- **Despesas do livro-caixa:**
  - data, categoria, valor e descrição;
  - comprovante opcional, enviado ao Drive e não ao servidor.
- **Data de recebimento:** a sessão já tem `paid_at`. Permitir corrigir a data do recebimento (regime de caixa).
- **Aceite:**
  - CPF inválido é recusado.
  - O CPF não aparece em log, nem em texto puro no banco.

#### F2 — Carnê-Leão
- **Cálculo:** por mês, soma os recebimentos por CPF do pagador, abate as despesas dedutíveis e calcula o imposto pela tabela progressiva **do ano**.
- **Tabelas:** guardadas como dados versionados por ano. Nunca ficam fixas no código.
- **Saídas:**
  - relatório mensal;
  - arquivo para importar no Carnê-Leão Web (formato a confirmar na documentação da Receita);
  - lembrete do vencimento (último dia útil do mês seguinte).
- **Aviso fixo na tela:** "valores de apoio; confira com seu contador".
- **Falhas:**
  - **Tabela do ano não cadastrada:** bloqueia o cálculo com mensagem, sem usar a tabela antiga silenciosamente.
  - **Pagamento sem CPF:** lista as pendências antes de gerar.
- **Aceite:**
  - Casos de teste com valores conferidos à mão (faixas, limites, dedução).
  - O arquivo gerado foi importado com sucesso no Carnê-Leão Web, num teste manual.

#### F3 — Apoio ao Receita Saúde
- **Escopo:** reunir os dados de cada recebimento (pagador, CPF, valor, data) para facilitar a emissão do recibo no app Receita Saúde. A emissão continua sendo feita pelo profissional.

### Fase 4 — Produto

#### M1 — Cadastro aberto e perfis de profissão
- **Cadastro:** cadastro com verificação de e-mail; aprovação manual opcional (configurável), em vez de obrigatória.
- **Onboarding:** número no conselho, preço padrão e conexão com o Drive.
- **Perfis de profissão:** nome do conselho, modelo de evolução e termos ("sessão" ou "consulta"). Começa com Psicologia.

#### M2 — Planos e cobrança
- **Planos:** Grátis (agenda e pacientes), Essencial (ganhos, Carnê-Leão, prontuário, Drive) e Com IA (cota de horas e rascunhos).
- **Gateway:**
  - integração com o gateway (Asaas, Mercado Pago, Stripe ou Pagar.me) via **webhooks idempotentes** (ID do evento único e assinatura verificada);
  - nunca guardar dados de cartão, que ficam no gateway.
- **Inadimplência:** aviso e alguns dias de carência; depois, só leitura. **Nunca apagar dados por falta de pagamento.**
- **Limites:** recursos e cotas por plano conferidos **no servidor**.
- **Falhas:**
  - **Webhook repetido ou fora de ordem:** o processamento é idempotente e por estado.
  - **Gateway fora do ar:** o acesso continua e o sistema reconcilia depois.
- **Aceite:** testes com webhooks repetidos, fora de ordem e com assinatura inválida (recusado).

#### M3 — Site e aquisição
- Página de apresentação.
- Calculadora gratuita de Carnê-Leão, que roda no navegador e não guarda nada.
- Modelo de prontuário e de TCLE para baixar.
- Programa de indicação.
- Sem rastreadores de terceiros dentro do app. No site público, só análise que respeite a privacidade.

## 6. Segurança transversal (vale para todo PR)

### 6.1 Prevenção de vazamento: onde os dados costumam escapar
| Canal | Regra |
|---|---|
| Logs da aplicação | Só o que está na lista permitida; teste automático de log limpo |
| Mensagens de erro | `ProblemDetail` com código e mensagem genérica; nada de stack trace, SQL ou valores enviados (já configurado em `server.error.*`) |
| URLs | Nenhum dado pessoal em query string ou caminho (só IDs); `Referrer-Policy: no-referrer` |
| Cache do navegador/proxy | `Cache-Control: no-store` em toda a `/api` |
| Armazenamento do navegador | Nada clínico em `localStorage`/`sessionStorage`; rascunho e áudio só no IndexedDB, com validade e (o áudio) criptografado |
| Nomes de arquivo | Sem nome completo de paciente por padrão |
| E-mails e notificações | Nunca dado de paciente |
| Backups | Criptografados; o banco não tem conteúdo clínico |
| Banco | CPF criptografado na aplicação; usuário da aplicação sem DDL; disco do servidor criptografado |
| Fornecedores | Só o mínimo, pseudonimizado, com DPA |
| Ferramentas de erro (Sentry etc.) | Se usar, com corpo de requisição, cabeçalhos e cookies desligados, e filtro de dados pessoais |
| Exportações | Só pelo dono da conta, registradas na auditoria |

### 6.2 Porta dos fundos e cadeia de suprimentos
- Nenhum usuário, senha, token ou endpoint "de manutenção" no código. Busca automática no CI por padrões de segredo (gitleaks ou equivalente).
- Endpoints do Actuator: só `health`, sem detalhes (já configurado).
- Perfil `dev` (conta de desenvolvimento) **nunca** ativo em produção: a aplicação recusa subir com `dev` se detectar ambiente de produção.
- Dependências:
  - lockfiles commitados;
  - `npm audit` e OWASP Dependency-Check (ou equivalente) no CI;
  - atualizações revisadas, não automáticas;
  - pacote novo só com justificativa no PR.
- Imagens Docker com versão fixa (digest) e usuário não-root.
- Branch `main`/`develop` protegida: PR obrigatório, CI verde.
- Revisão de segurança (checklist da seção 8) em todo PR que toque autenticação, dados de paciente, integrações ou infraestrutura.

### 6.3 Testes de segurança obrigatórios
- **Isolamento:** para **cada** endpoint com ID de recurso, um teste em que a conta B tenta acessar o recurso da conta A e recebe 404.
- **Autenticação:** todo endpoint novo nasce exigindo login, e há teste do 401 sem sessão. Rotas públicas ficam numa lista explícita, com teste.
- **CSRF:** um POST/PUT/DELETE sem token é recusado.
- **Log limpo e ausência de conteúdo clínico no banco:** um teste procura no schema colunas com nomes como `note`, `evolution`, `transcript`, `content` ou `audio` e falha se aparecer alguma.
- **ArchUnit:** além das regras atuais, a camada web não acessa repositórios diretamente; nenhum módulo além do `auth` lê a tabela de usuários.

## 7. Tratamento de erros e falhas

### 7.1 Padrão
- **Erros de negócio:** `BusinessRuleException`, convertida em `ProblemDetail` com um código estável (por exemplo `PATIENT_NOT_FOUND`). A tela traduz o código numa mensagem em português.
- **Erros inesperados:** 500 com o ID da requisição, que a tela mostra ("informe este código ao suporte") e que aparece no log, sem dados.
- **Validação:** mensagens por campo; o servidor nunca confia só na validação da tela.
- **Concorrência:** a versão otimista (`version`) já existe. Num conflito, a resposta é 409 e a tela recarrega e avisa.
- **Idempotência:** operações que podem ser repetidas (marcar evolução, pagamento, webhook) usam uma chave de idempotência.

### 7.2 Integrações externas (Drive, IA, transcrição, e-mail, cobrança)
- Timeout explícito em toda chamada.
- Novas tentativas com espera crescente, só em erros temporários (timeout, 429, 5xx) e só em operações idempotentes.
- Circuit breaker: depois de falhas seguidas, para de tentar por um tempo e mostra "indisponível".
- **A falha de uma integração nunca derruba o resto:** a agenda funciona sem Drive, sem IA e sem o gateway.
- **O trabalho do usuário nunca se perde em silêncio:** texto e áudio ficam no aparelho até a confirmação de que foram salvos.

### 7.3 Tabela de falhas que precisam ter comportamento definido
| Situação | Comportamento esperado |
|---|---|
| Sem internet no iPad | Aviso no topo; a agenda em leitura (cache do TanStack Query); rascunho e gravação continuam locais |
| Sessão expirou no meio da escrita | O rascunho fica no aparelho; volta para ele depois do login |
| Servidor reiniciou durante uma gravação | Nada se perde, porque a gravação é local |
| Banco fora do ar | 503 com mensagem amigável; healthcheck alerta o admin |
| Backup falhou | Alerta no mesmo dia |
| Certificado vencendo | Alerta 14 dias antes |
| Crédito da IA acabou | A IA fica indisponível com mensagem; o resto funciona; alerta para o admin |
| Webhook de pagamento duplicado | Processado uma vez só |
| Migração quebrada no deploy | O deploy é abortado e a versão anterior continua no ar |
| Dois aparelhos editando o mesmo paciente | 409 no segundo; recarrega e avisa |
| Usuário apaga a pasta do Aurora no Drive | Recria e avisa que os arquivos antigos estão na lixeira do Google |

## 8. Definição de pronto (todo PR)

- [ ] Branch `feature/<id>-<nome>` a partir da `develop`; PR para a `develop` com descrição, como testar e riscos.
- [ ] Princípios da seção 2 respeitados; nenhum conteúdo clínico persistido no servidor.
- [ ] Testes: unidade (domínio), API (Testcontainers), isolamento entre contas, 401/CSRF e casos de erro da entrega.
- [ ] `mvn test` e `npm test` verdes; `npx tsc -b` limpo; build ok.
- [ ] Migrações Flyway novas, nunca editar uma migração aplicada; compatíveis com a versão anterior do código.
- [ ] Sem segredo no diff; sem dependência nova sem justificativa.
- [ ] Logs revisados; nenhum dado pessoal ou clínico.
- [ ] Mensagens de erro em português claro na tela; códigos estáveis na API.
- [ ] Testado no iPad (ou na emulação do Safari iOS) e no modo escuro.
- [ ] Nomes descritivos; arquivos em CRLF (exceto `*.sh`).
- [ ] Documentação atualizada: este plano (status da entrega) e o README, se mudou como rodar.

## 9. Decisões em aberto

| Decisão | Opções | Recomendação atual |
|---|---|---|
| Refresh token do Google | Guardar criptografado no servidor / só no navegador | Só no navegador no início |
| Rascunho local | IndexedDB com validade de 24 h / só em memória | IndexedDB com 24 h e aviso |
| Fornecedor de transcrição | A definir | Escolher pela política de dados (DPA, sem treino, retenção) antes do preço |
| Hospedagem | VPS no Brasil / nuvem grande | VPS no Brasil com backup em outro provedor |
| Gateway de cobrança | Asaas / Mercado Pago / Stripe / Pagar.me | Decidir em M2 pela taxa de Pix Automático e de cartão |
| Modelo de evolução | Padrão CFP / modelo da usuária | Padrão CFP configurável; ajustar quando a usuária definir |

## 10. Status das entregas

| Entrega | Status |
|---|---|
| Agenda, pacientes, recorrência | ✅ |
| Cadastro com aprovação | ✅ |
| G1/G2 — Ganhos | ✅ |
| Menu, Configurações, modo escuro | ✅ |
| Modo casa | ✅ |
| E2 — Hospedagem | ⏳ próximo |
| S1–S4 | ⏳ |
| P1–P6 | ⏳ |
| F1–F3 | ⏳ |
| M1–M3 | ⏳ |

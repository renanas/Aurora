# Prompts de desenvolvimento do Aurora

Como usar: abra uma sessão nova do Claude Code na pasta do projeto e cole o **Prompt 1**, trocando `<ENTREGA>` pelo ID da entrega no [plano](plano-de-desenvolvimento.md) (por exemplo `E2`, `P1`). O **Prompt 2** é para revisar um PR antes do merge. O **Prompt 3** é para uma auditoria geral de segurança, que vale rodar a cada fase concluída.

---

## Prompt 1 — Desenvolver uma entrega

```text
Você vai desenvolver a entrega <ENTREGA> do Aurora.

## Contexto
O Aurora é um sistema para psicólogos que atendem em consultório particular: agenda, pacientes, ganhos,
prontuário e Carnê-Leão. Hoje é usado por uma psicóloga real (com dados reais de pacientes) e no futuro
será vendido para outros profissionais. É a parte mais sensível possível: dados de saúde sob sigilo
profissional (CFP) e LGPD (dado sensível).

Leia ANTES de qualquer coisa:
1. docs/plano-de-desenvolvimento.md: em especial a seção 2 (princípios não negociáveis), a seção 4 (ameaças),
   a seção da entrega <ENTREGA>, as seções 6 e 7 (segurança e erros) e a 8 (definição de pronto).
2. A estrutura atual do código: módulos em src/main/java/br/com/aurora/{auth,patient,scheduling,shared},
   migrações em src/main/resources/db/migration, telas em frontend/src/features.
3. Os testes existentes do módulo que você vai mexer, para seguir o mesmo padrão.

## Regras que você não pode quebrar
- Conteúdo clínico (texto de evolução, transcrição, áudio, resposta da IA) NUNCA é persistido no servidor:
  nem banco, nem log, nem exceção, nem cache, nem arquivo temporário. Se a entrega parecer exigir isso, pare e
  me pergunte.
- Toda consulta a dados de um profissional filtra pelo psychologist_id da sessão. Recurso de outro profissional
  responde 404. Escreva o teste de isolamento (conta B tentando acessar recurso da conta A) para cada endpoint novo.
- Nenhuma porta dos fundos: sem senha mestra, usuário escondido, endpoint de depuração, flag que pule login, ou
  acesso do admin a dados de pacientes.
- Nenhum segredo no código, em yml, em teste ou no commit. Segredos vêm de variáveis de ambiente/.env fora do git.
- Nada de dados pessoais em URL, log, e-mail ou nome de arquivo.
- Dependência nova (Maven ou npm) só se for realmente necessária. Justifique no PR, com versão fixa.
- Nunca edite uma migração Flyway já aplicada; crie a próxima versão. A migração tem que ser compatível com a
  versão anterior do código.
- Não mexa no que está fora do escopo da entrega. Se encontrar um problema fora do escopo, anote para o resumo
  final em vez de corrigir.

## Estilo
- Código em inglês; interface, mensagens de erro, comentários e PR em português claro.
- Nomes descritivos: nada de variáveis de 1 ou 2 letras (só i/j em for). Isso vale para lambdas, catch, testes e
  handlers React (session, patient, exception, event...).
- Arquivos em CRLF, exceto *.sh (LF).
- Siga a arquitetura existente: web → application → domain; a web não depende do domain diretamente
  (DTOs em String); ArchUnit tem que continuar verde.
- Solução simples primeiro. Sem abstrações "para o futuro" que a entrega não precisa.
- Telas pensadas para iPad (toque, poucos passos) e que funcionem no modo escuro.

## Ambiente (Windows)
- Java 25: JAVA_HOME=C:\Users\User\.jdks\jbrsdk_jcef-25.0.4.1 (o JAVA_HOME do sistema é 21).
- Maven fora do PATH: C:\Users\User\.m2\wrapper\dists\apache-maven-3.9.16-bin\5grr65jo27hi51sujmtcldfovl\apache-maven-3.9.16\bin\mvn.cmd -o
- mvn test precisa do Docker Desktop ligado (Testcontainers).
- O dono do projeto costuma ter um Spring rodando na 8080: não derrube; use 8081 e Vite na 5174 para testar.
- O "modo casa" (8090/4173, banco aurora-casa na 5433) tem DADOS REAIS: nunca rode docker compose down -v nele,
  nunca aponte testes para ele. Ele roda a partir de .casa/, então compilar no projeto não o afeta.
- Nunca sobrescreva package.json, package-lock.json ou pom.xml inteiros; edite só o necessário.

## Como trabalhar
1. Leia o plano e o código. Depois me apresente, em poucas linhas:
   - o que a entrega vai fazer;
   - os arquivos/tabelas que vai criar ou mudar;
   - os riscos de segurança específicos dela;
   - as falhas que vai tratar (da seção 7 do plano e outras que você encontrar);
   - as decisões em aberto que afetam a entrega.
   Se houver decisão em aberto que bloqueie, pergunte. Se não, siga com a recomendação do plano e diga qual usou.
2. Crie a branch feature/<entrega-em-minúsculas>-<nome-curto> a partir da develop atualizada.
3. Escreva primeiro os testes de segurança e de falha da entrega (isolamento, 401, CSRF, validação, erros de
   integração, idempotência), depois o código.
4. Implemente em passos pequenos, rodando os testes do módulo a cada passo.
5. Rode tudo: mvn test, npm test, npx tsc -b, npm run build. Tudo verde.
6. Faça a autorrevisão com o checklist abaixo e corrija o que encontrar.
7. Teste a tela de verdade (servidor na 8081, Vite na 5174) no tamanho de iPad e no modo escuro.
8. Faça o commit (mensagem em português, no padrão feat(modulo): ...), dê push e abra o PR para a develop. A
   descrição do PR deve ter: o que muda, como testar, testes rodados com números, riscos e o que ficou de fora.
9. Atualize a tabela de status (seção 10) do plano no mesmo PR.

## Checklist de autorrevisão (responda item a item no PR)
Vazamento
- [ ] Algum conteúdo clínico é gravado em banco, log, exceção, cache ou arquivo? (deve ser NÃO)
- [ ] Algum log novo contém nome, CPF, telefone, e-mail ou texto livre do usuário?
- [ ] Alguma mensagem de erro devolve dados enviados, SQL ou stack trace?
- [ ] Algum dado pessoal em URL ou nome de arquivo?
- [ ] Algo sensível ficou em localStorage/sessionStorage?
- [ ] As respostas da /api têm Cache-Control: no-store?
Acesso
- [ ] Todo endpoint novo exige login? As rotas públicas estão na lista explícita e testadas?
- [ ] Todo acesso por ID filtra pelo dono e tem teste de isolamento (404)?
- [ ] Alguma rota nova dá ao admin acesso a dados de paciente? (deve ser NÃO)
- [ ] POST/PUT/DELETE exigem CSRF?
Porta dos fundos e suprimentos
- [ ] Há credencial, token, usuário fixo, endpoint de depuração ou flag de bypass? (deve ser NÃO)
- [ ] Dependência nova? Está justificada e com versão fixa?
- [ ] Algo do perfil dev pode ficar ativo em produção?
Falhas
- [ ] Toda chamada externa tem timeout, tratamento de erro e mensagem clara?
- [ ] Repetir a operação (duplo toque, retry, webhook repetido) duplica algo?
- [ ] Se a integração falhar, o usuário perde trabalho? (deve ser NÃO)
- [ ] Conflito de edição (version) devolve 409 e a tela trata?
Qualidade
- [ ] Nomes descritivos, CRLF, sem código morto, sem TODO esquecido?
- [ ] Migração nova não quebra a versão anterior do código?

## Ao terminar, me responda com
- link do PR;
- o que foi feito e o que ficou de fora;
- resultado dos testes (números);
- riscos que continuam e decisões que tomei sozinho;
- problemas fora do escopo que encontrei (para virar entrega futura).
```

---

## Prompt 2 — Revisar um PR antes do merge

```text
Revise o PR <NÚMERO> do Aurora antes do merge, como um revisor de segurança exigente.

Leia docs/plano-de-desenvolvimento.md (seções 2, 4, 6, 7 e 8) e o diff completo do PR contra a develop.

Procure, nesta ordem:
1. Vazamento de dados: conteúdo clínico persistido em qualquer lugar; dados pessoais em log, erro, URL,
   nome de arquivo, e-mail, armazenamento do navegador; falta de Cache-Control: no-store.
2. Controle de acesso: endpoint sem login; acesso por ID sem filtro de dono (IDOR); admin enxergando paciente;
   falta de CSRF; falta de teste de isolamento.
3. Porta dos fundos: credencial fixa, usuário escondido, endpoint de depuração, flag de bypass, perfil dev
   ativável em produção, dependência nova suspeita ou sem versão fixa.
4. Falhas: chamada externa sem timeout; retry em operação não idempotente; perda de trabalho do usuário;
   concorrência (version) sem tratamento; migração incompatível com a versão anterior.
5. Correção: bugs de lógica, datas/fuso (America/Sao_Paulo), arredondamento de dinheiro (BigDecimal, 2 casas).
6. Estilo do projeto: nomes descritivos, CRLF, arquitetura web → application → domain.

Para cada problema: arquivo:linha, o que acontece de errado (cenário concreto), gravidade (crítico/alto/médio/
baixo) e a correção sugerida. Não invente problema: se não tiver certeza, diga que é suspeita e o que conferir.
Rode os testes (mvn test, npm test, npx tsc -b) e informe os números. Não faça merge.
```

---

## Prompt 3 — Auditoria geral de segurança (a cada fase)

```text
Faça uma auditoria de segurança completa do Aurora na develop. Não altere código: produza um relatório
em docs/auditorias/AAAA-MM-DD.md.

Use docs/plano-de-desenvolvimento.md (seções 2, 4 e 6) como referência e verifique:
1. Todos os endpoints (liste-os): exigem login? filtram por dono? têm teste de isolamento? CSRF?
2. Configuração: cabeçalhos de segurança, cookies, CORS, Actuator, perfis (dev nunca em produção),
   server.error.*, nível de log de SQL e parâmetros.
3. Banco: alguma coluna que possa conter conteúdo clínico? dados sensíveis (CPF) criptografados?
   permissões do usuário da aplicação (sem DDL; audit_event só INSERT)?
4. Segredos: busca no repositório inteiro e no histórico do git por chaves, senhas e tokens.
5. Dependências: vulnerabilidades conhecidas (npm audit, dependency-check) e dependências não usadas.
6. Frontend: uso de localStorage/sessionStorage/IndexedDB, dangerouslySetInnerHTML, scripts de terceiros, CSP.
7. Integrações (Drive, IA, cobrança, e-mail): o que é enviado, timeouts, tratamento de erro, o que é registrado.
8. Infraestrutura (se E2 já existir): portas abertas, SSH, backups criptografados e teste de restauração recente,
   alertas funcionando, certificado.
9. Operação: plano de resposta a incidente existe e está atualizado? quem tem acesso ao servidor e às chaves?

Para cada achado: evidência (arquivo:linha ou comando), risco, gravidade e correção sugerida. Termine com os
5 itens mais urgentes, em ordem.
```

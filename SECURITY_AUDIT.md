# Auditoria de segurança — Radar de Estágios

**Data:** 1º de dezembro de 2026
**Alvo:** `https://gustavohcgit.github.io/InternDex/` e projeto Supabase `ypoynxcspxcojuijbamb`
**Tipo:** revisão autorizada e limitada; testes não destrutivos

## Escopo e método

Foram revisados os arquivos `index.html` e `feedback.html`, as políticas RLS de `public.items` e `public.site_feedback`, a RPC de resumo de feedback e respostas HTTP públicas. Foram consultados caminhos públicos típicos de configuração, conferido o comportamento anônimo do PostgREST e enviados payloads inválidos. Não foram usados força bruta, DoS, teste de carga, credenciais de terceiros ou tentativas de acesso a contas de usuários.

## Achados e ações

### F-01 — Leitura pública de feedbacks (corrigido)

A política RLS existente permitia `SELECT` com `USING (true)` para os papéis `anon` e `authenticated`; a página também listava comentários e média. Embora a tabela estivesse vazia na última verificação, qualquer feedback futuro ficaria legível publicamente.

**Correção:** removida a política de leitura pública, revogada a permissão SQL `SELECT` para `anon` e `authenticated`, removida a RPC pública `get_site_feedback_summary()` e retiradas da página a lista, a média e todas as chamadas de leitura. Os envios continuam permitidos; nenhum registro foi apagado. Após a correção, a consulta anônima à tabela respondeu HTTP 401 e a RPC antiga HTTP 404.

**Acesso administrativo:** consultar `Table Editor → site_feedback` no projeto Supabase, usando uma conta com permissão administrativa no projeto. O formulário não coleta nome/e-mail e não envia notificações; os envios ficam na tabela.

### F-02 — Isolamento de candidaturas (nenhuma falha encontrada)

As quatro políticas de `public.items` restringem `SELECT`, `INSERT`, `UPDATE` e `DELETE` a `auth.uid() = user_id`. O teste anônimo retornou lista vazia (HTTP 200, `[]`); a inspeção das políticas confirmou que os acessos autenticados são associados ao próprio usuário. Não foram usados tokens de outros usuários para tentar transpor essa barreira.

### F-03 — Risco de injeção no navegador (mitigado e testado)

O feedback era anteriormente exibido com `textContent`, não como HTML, e não foi identificado XSS ativo nesse caminho. A revisão do painel confirmou escape dos campos dinâmicos (`&`, `<`, `>`, aspas) e restrição de links a HTTP/HTTPS, com `rel="noopener"` para novas abas. A listagem pública foi removida. Foram adicionadas verificações para ausência de renderização HTML de feedback e de handlers HTML inline; o tratamento da imagem de logo foi movido para um listener JavaScript compatível com CSP.

Não foi enviado um comentário malicioso válido ao banco de produção para evitar criar lixo persistente. A proteção de renderização é validada por inspeção/testes de código, não por uma tentativa de armazenar payload em produção.

### F-04 — Proteções de cabeçalho incompletas no GitHub Pages (mitigação parcial; limitação aberta)

A resposta do GitHub Pages forneceu HSTS (`max-age=31556952`), mas não apresentou cabeçalhos HTTP `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` ou `Permissions-Policy`.

**Mitigação aplicada:** política CSP por `<meta>` nas páginas, com hashes SHA-256 dos scripts inline, allowlist para Supabase/JSDelivr/fontes, `object-src 'none'`, `base-uri 'self'` e atualização para HTTPS. Foi adicionada política `no-referrer` por meta e proteção JavaScript contra enquadramento. O CSP mantém `unsafe-inline` apenas em `style-src`, necessário para estilos existentes; não permite JavaScript inline sem hash.

**Limite residual:** uma política CSP em `<meta>` não substitui cabeçalhos HTTP e não protege `frame-ancestors`; a proteção JavaScript contra iframe é apenas defesa de melhor esforço. O GitHub Pages não permite definir esses cabeçalhos por um arquivo do repositório. Para obter garantias fortes de `frame-ancestors`/`X-Frame-Options`, `X-Content-Type-Options` e `Permissions-Policy`, é necessário usar uma camada de hospedagem/proxy que permita configurar cabeçalhos de resposta.

### F-05 — Envio anônimo pode sofrer spam (risco residual conhecido)

A tabela precisa aceitar feedback de visitantes sem conta, então inserções anônimas válidas permanecem habilitadas. A política do banco aceita somente nota de 1–5 e comentário aparado de 5–600 caracteres; testes confirmaram rejeição de nota fora da faixa e comentários curtos/longos. Isso **não** é rate limit: não há CAPTCHA nem limitação robusta por IP/identidade, e controles apenas no navegador seriam contornáveis.

Esse limite foi documentado em vez de simular uma proteção fraca ou instalar um bloqueio global que poderia impedir visitantes legítimos. Uma próxima etapa de mitigação forte requer CAPTCHA/serviço de verificação ou endpoint server-side com segredo e limitação de taxa.

### F-06 — Arquivos/configuração do repositório expostos por caminhos comuns (nenhuma exposição observada)

As sondagens GET a `/.env`, `/.git/HEAD`, `/.git/config` e `/supabase/config.toml` retornaram 404. O código contém somente a chave publicável do Supabase, que é destinada ao cliente; não foi encontrada chave `service_role`/`sb_secret` no código versionado.

## Testes automatizados

A bateria está em `tests/security_checks.py`:

- `python3 tests/security_checks.py`: verificações locais de privacidade, limites, escape, CSP/hashes, ausência de handlers inline, proteção contra iframe, regressão do prompt e fumaça da marcação/filtro de favoritas.
- `python3 tests/security_checks.py --live`: sondagens HTTP não destrutivas do site e Supabase; não cria feedback válido e não altera registros.

Antes da publicação, os seis testes locais passaram, o parser HTML aceitou as duas páginas e os 21 scripts JavaScript inline passaram `node --check` (19 no painel e 2 na página de feedback). `git diff --check` também passou. Os resultados HTTP do banco após aplicar a migração foram: leitura pública de feedback 401; RPC removida 404; candidaturas anônimas `[]`; nota inválida rejeitada 401 sem inserção.

Durante a primeira execução live, o caso rotulado como “comentário curto” usava o texto `curto`, que tem exatamente cinco caracteres e portanto é válido. A requisição criou temporariamente uma linha de teste; ela foi removida imediatamente por ID exato e conferência de nota/comentário. Nenhum outro registro foi alvo. O caso automatizado foi corrigido para quatro caracteres (`curt`) e os testes live repetidos após o deploy.

**Resultado final pós-deploy da auditoria original:** `python3 tests/security_checks.py --live` passou nos 12 testes (6 locais e 6 live). O site serviu a página privada/CSP; a API negou leitura anônima de feedback (401), a RPC removida retornou 404, as entradas inválidas foram rejeitadas, `items` permaneceu invisível a anônimos e os caminhos de configuração testados retornaram 404. A linha temporária acima não existe mais.

**Regressão funcional do prompt:** a suíte foi ampliada com um teste local e um teste live para confirmar que o prompt gerado não contém lista nem referência a candidaturas, vagas salvas ou ao painel, preserva os filtros de perfil e prioriza oportunidades recentes em uma busca ampla. Após a publicação desta alteração, a suíte completa passou em 14 testes (7 locais e 7 live).

**Favoritas:** foram adicionados testes locais e live para a estrela por candidatura, filtro “Favoritas” e uso do fluxo existente de persistência local e na coleção de candidaturas da conta. A validação completa após a publicação passou em 16 testes (8 locais e 8 live).

## Limitações desta auditoria

A auditoria cobre o código estático, regras Supabase observáveis e sondagens públicas de baixo impacto; não é um pentest de infraestrutura completo nem substitui análise profissional independente. Não foram testados login com senhas, tentativas de força bruta, contas de usuários distintos, vulnerabilidades internas do GitHub/Supabase, disponibilidade sob carga ou integrações OAuth reais. As limitações de cabeçalhos e prevenção de spam acima permanecem explícitas.

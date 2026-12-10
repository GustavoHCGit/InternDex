# InternDex

[Acessar o site publicado →](https://gustavohcgit.github.io/InternDex/)

Painel para organizar a busca por oportunidades: candidaturas, prazos, etapas dos processos seletivos e vagas abertas, tudo em um só lugar. Nasceu para estágios e hoje também cobre trainee e vagas efetivas em vários níveis (júnior, pleno, sênior), em português e inglês. A busca é assistida pela Manus, por meio de prompts gerados pelo próprio site.

> Antes chamado "Radar de Estágios".

## Por que criei

Durante a busca pelo primeiro estágio, as informações ficavam espalhadas entre e-mails, abas abertas e anotações: prazo de inscrição, data do teste online, entrevista, bolsa, benefícios. Além disso, pedir vagas a uma IA gerava resultados repetidos. Criei o painel para ver tudo em uma única tela, não perder prazos e evitar vagas repetidas.

## O que ele faz

- **Candidaturas:** registra empresa, vaga, link, remuneração e benefícios, com status (Interessado, Inscrito, Em andamento, Aprovado, Reprovado ou Desistiu); permite marcar favoritas com estrela e filtrá-las.
- **Etapas e prazos:** cada candidatura tem suas etapas (teste, entrevista, case…) com data e prazo, e o painel mostra a próxima etapa e quantos dias faltam.
- **Próximos prazos:** lista lateral ordenada por data, com destaque em vermelho e amarelo para o que está perto de vencer.
- **Vagas abertas:** área para guardar vagas encontradas antes de virarem candidaturas.
- **Busca e filtros:** por empresa ou vaga, por status e ordenação por prazo.
- **Busca de vagas com a Manus:** formulário que gera um prompt personalizado (veja abaixo).
- **Idiomas:** interface em português e inglês.
- **Backup:** exporta e importa os dados em JSON.
- **Conta com login:** com o Supabase configurado, os dados ficam na nuvem, separados por usuário. Sem essa configuração, o site funciona em modo local, salvando só no navegador.
- **Feedback privado:** visitantes enviam nota e comentário; só o administrador do projeto Supabase consulta os registros.
- [CONFIRMAR] **Atalhos do Gmail:** apague esta linha se foram removidos.

## Busca de vagas com a Manus

Na janela "Buscar vagas com a Manus" você preenche o perfil e o site monta o prompt:

- **O que procura:** cargos [CONFIRMAR: com catálogo de sugestões e texto livre], onde buscar (sites oficiais, LinkedIn, Indeed, Glassdoor ou outro site), tipo de vaga (estágio, trainee, efetivo, meio período, temporário, freelance) e nível (qualquer, júnior, pleno, sênior).
- **Localização:** país, cidade e modalidade.
- **Remuneração:** mínimo, moeda e período.
- **Preferências:** quantidade de vagas, empresas de interesse, curso e previsão de formatura.
- **Currículo (opcional):** texto, arquivo ou link. Se informado, a Manus calcula compatibilidade, pontos fortes e lacunas; se não, a análise é ignorada.

**Passo a passo**

1. Preencha o perfil e as preferências.
2. Copie o prompt e cole na Manus.
3. A Manus pesquisa e devolve um JSON.
4. Cole o JSON no site e clique em **Importar vagas**.

**Repetidas:** [CONFIRMAR e ajustar] na importação, vagas já salvas são ignoradas, comparando o link normalizado (sem parâmetros de rastreio) e empresa + vaga + local. O site informa quantas foram novas e quantas ignoradas.

**Formato do JSON** (exemplo fictício):

```json
[
  {
    "empresa": "EXEMPLO Ltda.",
    "dominio_empresa": "exemplo.com",
    "logo_url": null,
    "banner_url": null,
    "vaga": "Estágio em Análise de Dados",
    "local": "São Paulo, SP (híbrido)",
    "link": "https://exemplo.com/carreiras/123",
    "prazoInscricao": "2027-01-31",
    "bolsaMensal": "não informado",
    "bolsaFonte": "",
    "beneficios": "",
    "requisitos": "",
    "fonte": "Página oficial",
    "compatibilidade": null,
    "pontosFortes": [],
    "lacunas": []
  }
]
```

## Currículo na busca

O texto, o link e a opção de anexo do currículo ficam no armazenamento local do navegador (`radar-filtros-v1`), não no banco. TXT, MD e PDF são lidos localmente; os PDFs usam a cópia local do PDF.js em `assets/vendor/pdfjs/`, sob a licença incluída nesse diretório. O arquivo PDF não é enviado para extração. O texto inserido no prompt é limitado a 12.000 caracteres e só é enviado à Manus quando o usuário copia o prompt. A opção de anexar o PDF na conversa da Manus continua disponível.

## Imagens de vagas

O JSON pode fornecer `dominio_empresa`, `logo_url` e `banner_url`; também são aceitos aliases antigos de domínio e logo. As URLs de logo e banner só são exibidas quando usam HTTPS. Sem logo verificada, o painel tenta o favicon do domínio via Google S2 e, se falhar, mostra a inicial da empresa em um círculo. O banner usa exclusivamente a URL OG da própria página da vaga, quando informada; sem ela, usa um gradiente local. A CSP permite imagens HTTPS para acomodar hosts oficiais variados. O favicon é servido pelo Google e as fontes podem vir do Google Fonts; esses serviços e seus endereços podem mudar.

## Idiomas

A interface está em português e inglês. Os textos ficam em `i18n.js`, em um dicionário por idioma, e a escolha é salva no navegador. Para adicionar um idioma, crie um novo dicionário com as mesmas chaves e inclua-o na lista de idiomas. O idioma do prompt acompanha o da interface, mantendo as chaves do JSON e o título original da vaga.

## Privacidade e segurança

- Cada usuário só acessa os próprios dados (RLS no Supabase).
- Currículo processado no navegador e não salvo no banco.
- Feedback sem leitura pública (detalhes abaixo).
- O código público não contém a chave `service_role`.
- O texto das vagas importadas é tratado como dado, não como código.
- A auditoria está em `SECURITY_AUDIT.md`.

## Tecnologias

- HTML, CSS e JavaScript puro, sem build e sem frameworks
- Supabase (login e PostgreSQL); RLS isola as linhas de `items` por usuário
- PDF.js (leitura local de PDF)
- GitHub Pages
- Fontes Instrument Serif e Geist, via Google Fonts
- Design dark minimalista, responsivo para computador e celular

## Como configurar

O site abre em modo local sem nenhuma configuração. Para salvar na conta, com login:

### 1. Criar o banco (Supabase)

Crie uma conta em supabase.com e um projeto novo. Em **SQL Editor**, cole o código abaixo e clique em **Run**:

```sql
create table public.items (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null,
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, id)
);
alter table public.items enable row level security;
create policy "own rows" on public.items for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
```

Em **Project Settings → API**, copie a Project URL e a chave publicável (anon). No `index.html`, procure `RADAR_CONFIG` e preencha `supabaseUrl` e `supabaseKey`. A chave publicável pode ficar no código, porque a proteção dos dados vem das políticas RLS. **Nunca use a chave `service_role`.**

### 2. Definir quem pode criar conta

- **Uso pessoal:** depois de criar a sua conta, desative **Allow new users to sign up** em Authentication → Sign In / Providers.
- **Vários usuários (demonstração, hackathon):** mantenha o cadastro aberto. Cada pessoa começa com a conta vazia, e o RLS impede que alguém veja dados de outra.

Em Authentication → Sign In / Providers → Email, é possível desligar "Confirm email" para entrar na hora. [CONFIRMAR: o login com Google, quando configurado, exige registrar as URLs de redirecionamento do site no Supabase e no Google Cloud.]

### 3. Feedback privado

Os visitantes podem enviar uma nota e um comentário pelo link Feedback, mas a página não lista nem agrega avaliações. A política RLS de `site_feedback` permite `INSERT` validado, sem leitura pública; a leitura foi revogada para `anon` e `authenticated`, e a RPC pública de resumo foi removida. Para ver os envios, abra o painel do projeto Supabase em **Table Editor → site_feedback**. O formulário não coleta nome nem e-mail e não envia notificações. O controle de abuso é limitado: a validação de nota e tamanho é aplicada no banco, mas não há CAPTCHA nem rate limit robusto no servidor.

### 4. Publicar

Suba os arquivos para a branch `main` e ative o GitHub Pages (Settings → Pages → branch `main`, pasta `/root`). O GitHub Pages fornece HSTS, mas não permite configurar cabeçalhos como CSP e X-Frame-Options por arquivo. Por isso a CSP e a proteção contra iframe foram adicionadas no HTML; a proteção por cabeçalho `frame-ancestors`/`X-Frame-Options` depende de uma hospedagem que permita configurá-los.

## Auditoria e testes de segurança

A bateria `tests/security_checks.py` contém verificações locais e testes HTTP não destrutivos. Execute a partir da raiz do repositório:

```bash
python3 tests/security_checks.py
python3 tests/security_checks.py --live
```

O modo `--live` consulta o site e o Supabase apenas com a chave publicável: verifica o bloqueio de leitura anônima, a rejeição de nota inválida, o isolamento anônimo da tabela de candidaturas, os cabeçalhos e caminhos sensíveis comuns. Não envia feedback válido, não altera registros e não faz força bruta nem testes de carga. Escopo, achados e riscos residuais estão em `SECURITY_AUDIT.md`.

## Estrutura

```
index.html                    # painel, login e dados pessoais
i18n.js                       # dicionários e alternância PT/EN
resume.js                     # leitura local de currículo TXT/MD/PDF
assets/vendor/pdfjs/          # PDF.js local e licença
feedback.html                 # envio privado de feedback
supabase/migrations/20261201_make_site_feedback_private.sql
                              # migração que revoga leituras públicas
tests/security_checks.py      # bateria de testes locais e HTTP
SECURITY_AUDIT.md             # achados, correções e riscos residuais
README.md                     # esta documentação
```

[CONFIRMAR: acrescente aqui qualquer arquivo novo, como o catálogo de cargos.]

## Limitações

- A Manus pode errar prazos, requisitos, visto e remuneração. **Confirme sempre na página oficial da vaga.**
- O site não rastreia vagas sozinho: a busca depende de você executar o prompt na Manus.
- Logos e banners dependem de serviços externos e podem não aparecer.
- O controle de abuso do feedback é básico.

## Em desenvolvimento

- [CONFIRMAR] Conector MCP para a Manus consultar as vagas salvas e evitar repetições sem copiar e colar. Apague se não for planejado.
- Mais idiomas e mais países.

## Autor

Gustavo Henrique Constante Neto: [GitHub](https://github.com/GustavoHCGit) · [LinkedIn](https://linkedin.com/in/gustavohneto)

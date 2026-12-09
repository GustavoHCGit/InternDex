# Radar de Estágios

[**Acessar o site publicado →**](https://gustavohcgit.github.io/InternDex/)

Painel pessoal para organizar a busca por estágio: candidaturas, prazos, etapas dos processos seletivos e vagas abertas, tudo em um só lugar. O site também conta com a ajuda da [Manus](https://manus.im), por meio de prompts que orientam a leitura de uma vaga e a importação da candidatura no painel.

## Por que criei
Durante a busca pelo primeiro estágio, as informações ficavam espalhadas entre e-mails, abas abertas e anotações: prazo de inscrição, data do teste online, entrevista, bolsa, benefícios. Criei o Radar para ver tudo isso em uma única tela e não perder nenhum prazo.

## O que ele faz
- **Candidaturas:** registra empresa, vaga, link, bolsa e benefícios, com status (Interessado, Inscrito, Em andamento, Aprovado, Reprovado ou Desistiu); permite marcar com estrela e filtrar as favoritas.
- **Etapas e prazos:** cada candidatura tem suas etapas (teste, entrevista, case…) com data e prazo, e o painel mostra a próxima etapa e quantos dias faltam.
- **Próximos prazos:** lista lateral ordenada por data, com destaque em vermelho e amarelo para o que está perto de vencer.
- **Vagas abertas:** área separada para guardar vagas encontradas, antes de virarem candidaturas.
- **Busca e filtros:** busca por empresa ou vaga, filtro por status e ordenação por prazo.
- **Atalhos do Gmail:** abrem as buscas por e-mails de processos seletivos, testes e confirmações de inscrição. Cada candidatura usa o Gmail da conta do site por padrão, mas o botão **Escolher Gmail** permite selecionar outro endereço somente para aquela candidatura; o endereço alternativo fica salvo junto do item e pode ser removido deixando o campo vazio.
- **Integração com a Manus:** prompts prontos para a Manus pesquisar oportunidades abertas e recentes compatíveis com o perfil, ler vagas ou e-mails e gerar dados para importação no painel. A leitura e a importação dependem do navegador e da execução do prompt na Manus; o site não rastreia vagas ou Gmail sozinho.
- **Backup:** exporta e importa os dados em JSON.
- **Conta com login:** com o Supabase configurado e o login ativo, os dados ficam salvos na nuvem e acessíveis de qualquer navegador. Sem essa configuração, o site funciona em modo local, salvando só no navegador.
- **Feedback privado:** visitantes podem enviar nota e comentário; somente o administrador do projeto Supabase pode consultar os registros.

## Como funciona a integração com a Manus
1. Na Manus, o navegador do usuário é liberado para ela usar, então ela abre o painel já logada.
2. O usuário copia o prompt do botão **Organizar com a Manus** ou **Buscar vagas com a Manus** e cola na Manus. O prompt já leva o link do site.
3. A cada vaga, basta mandar o link. A Manus lê a página, extrai empresa, etapas, prazos e bolsa e, com o navegador liberado, pode abrir o painel para importar a candidatura. Se não conseguir abrir o painel, ela pode devolver o JSON para importação manual.
4. Para imagens, o JSON pode trazer `logo` com uma URL direta e oficial e `logoDominio` com o domínio oficial da empresa. Isso funciona mesmo quando a vaga está em Gupy, LinkedIn ou outro agregador. Se esses campos vierem vazios, o painel tenta o domínio do link, nomes de domínio derivados da empresa e, por fim, mostra a inicial da empresa.

## Tecnologias
- HTML, CSS e JavaScript puro, sem build e sem frameworks
- [Supabase](https://supabase.com) para login e PostgreSQL; RLS isola as linhas de `items` por usuário
- GitHub Pages para a hospedagem
- Fontes Instrument Serif e Geist, via Google Fonts
- Design dark minimalista, responsivo para computador e celular

## Como configurar
O site abre em modo local sem nenhuma configuração. Para salvar na conta, com login:

### 1. Criar o banco (Supabase)
1. Crie uma conta em supabase.com e um projeto novo.
2. Em **SQL Editor**, cole o código abaixo e clique em **Run**:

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

3. Em **Project Settings → API**, copie a **Project URL** e a chave publicável (`anon`).
4. No `index.html`, procure `RADAR_CONFIG` e preencha `supabaseUrl` e `supabaseKey`. A chave publicável pode ficar no código, porque a proteção dos dados vem das políticas RLS. Nunca use a chave `service_role`.

### 2. Proteger o acesso
- Em **Authentication → Sign In / Providers → Email**, é possível desligar "Confirm email" para entrar na hora.
- Depois de criar a sua conta, desative **Allow new users to sign up**, para que ninguém mais crie conta no seu site.

### 3. Feedback privado
Os visitantes ainda podem enviar uma nota e um comentário pelo link **Feedback**, mas a página não lista nem agrega avaliações. A política RLS de `site_feedback` permite `INSERT` validado, sem leitura pública; a leitura foi revogada para `anon` e `authenticated`, e a RPC pública de resumo foi removida. Para ver os envios, entre no painel do projeto Supabase e abra **Table Editor → site_feedback**. Só quem tiver permissão administrativa no projeto Supabase poderá consultar os registros. O formulário não coleta nome/e-mail e não envia notificações por e-mail. O controle de abuso é limitado: a validação de nota/tamanho é aplicada no banco, mas não há CAPTCHA nem rate limit robusto no servidor.

## Auditoria e testes de segurança
A bateria `tests/security_checks.py` contém verificações locais e testes HTTP não destrutivos. Execute a partir da raiz do repositório:

```sh
python3 tests/security_checks.py
python3 tests/security_checks.py --live
```

`--live` consulta o site e o Supabase usando apenas a chave publicável; verifica bloqueio de leitura anônima, rejeição de uma nota inválida, isolamento anônimo da tabela de candidaturas, cabeçalhos/políticas presentes e caminhos sensíveis comuns. Não envia feedback válido, não altera registros e não realiza força bruta nem testes de carga. O código-fonte público do site não contém a chave `service_role`.

O escopo, achados e riscos residuais estão registrados em [SECURITY_AUDIT.md](SECURITY_AUDIT.md).

## Currículo na busca
O texto, o link e a opção de anexo do currículo ficam no armazenamento local do navegador (`radar-filtros-v1`), não no banco. TXT, MD e PDF são lidos localmente; PDFs usam a cópia local do PDF.js em `assets/vendor/pdfjs/`, sob a licença incluída nesse diretório. O arquivo PDF não é enviado para extração. O texto inserido no prompt é limitado a 12.000 caracteres e só é enviado à Manus quando o usuário copia o prompt. A opção de anexar o PDF na conversa da Manus continua disponível.

## Imagens de vagas
O JSON pode fornecer `dominio_empresa`, `logo_url` e `banner_url`; também são aceitos aliases antigos de domínio e logo. As URLs de logo/banner só são exibidas quando usam HTTPS. Sem logo verificada, o painel tenta o favicon do domínio via Google S2 e, se falhar, mostra uma inicial circular. O banner usa exclusivamente a URL OG da própria página da vaga, quando informada; sem ela, usa um gradiente local. A CSP permite imagens HTTPS para acomodar hosts oficiais variados. O favicon é servido pelo Google e fontes podem vir de Google Fonts; esses serviços e seus endereços podem mudar.

GitHub Pages fornece HSTS, mas não permite configurar vários cabeçalhos HTTP como CSP e X-Frame-Options por arquivo. A CSP compatível e a proteção contra iframe foram adicionadas no HTML; a proteção por cabeçalho `frame-ancestors`/`X-Frame-Options` continua dependendo de uma hospedagem que permita configurar esses cabeçalhos.

### 4. Publicar
Suba os arquivos do repositório para a branch `main` e ative o **GitHub Pages** (Settings → Pages → branch `main`, pasta `/root`).

## Estrutura
```
index.html                                      # painel, login e dados pessoais
i18n.js                                         # dicionários e alternância PT/EN
resume.js                                       # leitura local de currículo TXT/MD/PDF
assets/vendor/pdfjs/                            # PDF.js local e licença
feedback.html                                   # envio privado de feedback
supabase/migrations/20261201_make_site_feedback_private.sql
                                                # migração que revoga leituras públicas
tests/security_checks.py                        # bateria automatizada local e HTTP
SECURITY_AUDIT.md                               # achados, correções e riscos residuais
README.md                                       # esta documentação
```

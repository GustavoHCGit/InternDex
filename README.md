# Radar de Estágios

Painel pessoal para organizar a busca por estágio: candidaturas, prazos, etapas dos processos seletivos e vagas abertas, tudo em um só lugar. O site também conta com a ajuda da [Manus](https://manus.im), que lê o link de uma vaga e cadastra a candidatura no painel automaticamente.

## Por que criei
Durante a busca pelo primeiro estágio, as informações ficavam espalhadas entre e-mails, abas abertas e anotações: prazo de inscrição, data do teste online, entrevista, bolsa, benefícios. Criei o Radar para ver tudo isso em uma única tela e não perder nenhum prazo.

## O que ele faz
- **Candidaturas:** registra empresa, vaga, link, bolsa e benefícios, com status (Interessado, Inscrito, Em andamento, Aprovado, Reprovado ou Desistiu).
- **Etapas e prazos:** cada candidatura tem suas etapas (teste, entrevista, case…) com data e prazo, e o painel mostra a próxima etapa e quantos dias faltam.
- **Próximos prazos:** lista lateral ordenada por data, com destaque em vermelho e amarelo para o que está perto de vencer.
- **Vagas abertas:** área separada para guardar vagas encontradas, antes de virarem candidaturas.
- **Busca e filtros:** busca por empresa ou vaga, filtro por status e ordenação por prazo.
- **Atalhos do Gmail:** abrem as buscas por e-mails de processos seletivos, testes e confirmações de inscrição.
- **Integração com a Manus:** prompts prontos para a Manus ler a vaga, ou os e-mails, e importar tudo para o painel.
- **Backup:** exporta e importa os dados em JSON.
- **Conta com login:** os dados ficam salvos na nuvem e acessíveis de qualquer navegador. Sem login configurado, o site funciona em modo local, salvando só no navegador.

## Como funciona a integração com a Manus
1. Na Manus, o navegador do usuário é liberado para ela usar, então ela abre o painel já logada.
2. O usuário copia o prompt do botão **Atualizar com a Manus** e cola na Manus uma vez. O prompt já leva o link do site.
3. A cada vaga, basta mandar o link. A Manus lê a página, extrai empresa, etapas, prazos e bolsa, abre o painel e importa a candidatura.

## Tecnologias
- HTML, CSS e JavaScript puro, em um único arquivo (`index.html`), sem build e sem frameworks
- [Supabase](https://supabase.com) para login (e-mail e senha) e banco de dados PostgreSQL, com Row Level Security: cada conta só enxerga as próprias linhas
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

3. Em **Project Settings → API**, copie a **Project URL** e a chave **anon public**.
4. No `js/app.js`, procure `RADAR_CONFIG` e preencha `supabaseUrl` e `supabaseKey`. A chave anon pode ficar no código, porque a proteção dos dados vem da regra acima. Nunca use a chave `service_role`.

### 2. Proteger o acesso
- Em **Authentication → Sign In / Providers → Email**, é possível desligar "Confirm email" para entrar na hora.
- Depois de criar a sua conta, desative **Allow new users to sign up**, para que ninguém mais crie conta no seu site.

### 3. Publicar
Suba os arquivos do projeto para o repositório e ative o **GitHub Pages** (Settings → Pages → branch `main`, pasta `/root`).

## Estrutura
```
index.html        # estrutura da página
css/style.css     # estilos e layout
js/app.js         # lógica e interações
README.md         # este arquivo
```
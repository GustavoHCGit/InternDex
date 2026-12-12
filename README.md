# InternDex

[Acessar o site publicado →](https://gustavohcgit.github.io/InternDex/)

O InternDex é um painel pessoal para organizar oportunidades de trabalho. Ele reúne candidaturas, vagas abertas, etapas de processos seletivos e próximos prazos em um só lugar. A busca é assistida pela Manus por meio de prompts gerados pelo próprio site.

O projeto começou com foco em estágios e hoje também atende vagas de trainee, efetivas, temporárias, freelance e meio período, em vários níveis e idiomas.

## O que o InternDex faz

- **Candidaturas:** registra empresa, vaga, link, remuneração e benefícios. Cada item pode ter status, notas e marcação de favorito.
- **Etapas e prazos:** organiza testes, entrevistas, cases e outras etapas com suas datas.
- **Próximos prazos:** reúne prazos de candidaturas e vagas abertas. Cada prazo pode ser ocultado individualmente e a lista tem rolagem independente em telas grandes.
- **Vagas abertas:** guarda oportunidades antes de elas virarem candidaturas. A área permite buscar, filtrar, abrir o link original, guardar ou descartar uma vaga.
- **Logos:** usa `logo_url` e `dominio_empresa` verificados, com aliases legados para manter importações antigas compatíveis. Quando necessário, tenta o favicon oficial do domínio.
- **Busca com a Manus:** gera um prompt editável com cargo, país, cidade, modalidade, tipo de vaga, nível, remuneração, empresas, currículo, quantidade e fontes de pesquisa.
- **Currículo:** aceita texto e arquivos TXT, MD ou PDF. A leitura acontece localmente no navegador e o texto extraído é incluído no prompt. O PDF original também pode ser anexado à conversa da Manus.
- **Idiomas:** interface e prompt em português e inglês.
- **Backup:** exporta e importa os dados em JSON.
- **Conta com login:** com o Supabase configurado, os dados ficam na nuvem e separados por usuário. Sem login, o site funciona em modo local.
- **Feedback privado:** visitantes podem enviar nota e comentário sem que as avaliações sejam exibidas publicamente.

## Busca de vagas com a Manus

Na janela **Buscar vagas com a Manus**, preencha o perfil e copie o prompt gerado. O prompt pode ser editado antes do envio e solicita uma lista JSON válida com os dados das oportunidades.

A quantidade de vagas aceita pelo site fica entre 1 e 10. O prompt orienta a Manus a pesquisar amplamente e continuar até atingir a quantidade solicitada, retornando menos somente quando não houver mais oportunidades abertas e compatíveis.

### Passo a passo

1. Preencha o perfil e as preferências.
2. Copie o prompt e cole na Manus.
3. Deixe a Manus pesquisar as fontes e devolver o JSON.
4. Cole o JSON no InternDex e clique em **Importar vagas**.

O importador evita duplicatas comparando o link normalizado e a combinação de empresa, vaga e local. Também atualiza registros existentes quando chegam informações novas, como logo ou domínio oficial.

## Formato do JSON

Exemplo fictício de uma vaga:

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

`banner_url` continua aceito no JSON para compatibilidade e análise dos dados, mas os cards atuais exibem a logo da empresa sem uma faixa de imagem sobre a vaga. As URLs de logo só são usadas quando estão em HTTPS e passam pelas validações do site.

## Currículo e privacidade

O texto, o link e a opção de anexar o currículo ficam no armazenamento local do navegador. Os identificadores históricos `radar-filtros-v1` e `radar-estagios-v1` são mantidos no código para preservar os dados já salvos por versões anteriores.

TXT, MD e PDF são lidos localmente. Os PDFs usam a cópia local do PDF.js em `assets/vendor/pdfjs/`. O arquivo PDF não é enviado para extração. O texto inserido no prompt é limitado a 12.000 caracteres e só é enviado à Manus quando o usuário copia o prompt.

Com o Supabase configurado, cada usuário acessa apenas os próprios dados pelas políticas RLS. O código público não contém a chave `service_role`.

## Tecnologias

- HTML, CSS e JavaScript puro, sem build e sem frameworks
- Supabase para login, sincronização e armazenamento
- PDF.js para leitura local de PDF
- GitHub Pages para publicação
- Instrument Serif e Geist via Google Fonts
- Layout responsivo para computador e celular

## Como configurar o Supabase

O site funciona em modo local sem configuração. Para habilitar login e sincronização:

1. Crie um projeto no [Supabase](https://supabase.com/).
2. Crie a tabela `public.items` com uma coluna `user_id`, uma coluna `kind`, uma coluna `id`, uma coluna `data` do tipo `jsonb` e uma coluna `updated_at`.
3. Ative RLS e permita que cada usuário acesse apenas as próprias linhas.
4. No `index.html`, preencha `RADAR_CONFIG` com a URL do projeto e a chave publicável.
5. Nunca use a chave `service_role` no site.

O projeto também contém migrações em `supabase/migrations/` para as regras de duplicidade, prazo de expiração e feedback privado.

## Testes

Execute a partir da raiz do repositório:

```bash
python3 -m unittest tests.security_checks -v
python3 tests/security_checks.py --live
```

O primeiro comando executa os testes locais. O modo `--live` faz verificações HTTP não destrutivas no site e no Supabase.

## Estrutura principal

```text
index.html                 # painel, prompts, importação, login e sincronização
i18n.js                    # dicionários e alternância PT/EN
resume.js                  # leitura local de TXT, MD e PDF
job-catalog-ui.js          # catálogo de cargos
mobile-nav.js              # navegação móvel
assets/vendor/pdfjs/       # PDF.js local e licença
feedback.html              # envio privado de feedback
supabase/migrations/       # migrações do banco
tests/security_checks.py   # testes locais e HTTP
SECURITY_AUDIT.md          # auditoria de segurança
README.md                  # esta documentação
```

## Limitações

- A Manus pode errar prazos, requisitos, visto e remuneração. Confirme os dados na página oficial da vaga.
- O InternDex não rastreia vagas sozinho. A busca depende da execução do prompt na Manus.
- Logos dependem de URLs HTTPS e de serviços externos de favicon.
- O controle de abuso do formulário de feedback é básico.

## Autor

Gustavo Henrique Constante Neto: [GitHub](https://github.com/GustavoHCGit) · [LinkedIn](https://linkedin.com/in/gustavohneto)

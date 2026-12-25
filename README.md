# Blog em Go

Estrutura inicial para um site estilo blog em Go. A base usa a biblioteca padrao para HTTP e templates, com dependencias pontuais para carregar YAML Front Matter, renderizar Markdown/GFM, sanitizar HTML e exibir formulas matematicas.

## Requisitos

- Go 1.26.12
- Node.js com suporte a `node --test` para os testes de consentimento (`make ci`).
- Make opcional, apenas para atalhos locais

## Comandos

```sh
make fmt
make vet
make content-lint
make test
make cover-check
make lighthouse
make run
make build
make export
make ci
```
 
Sem `make`, use os equivalentes com `go fmt ./...`, `go vet ./...`, `go test ./...`, `go run ./cmd/blog` e `go run ./cmd/export`.

## Estrutura

```text
cmd/blog/                 ponto de entrada da aplicacao
cmd/export/               gerador estatico para GitHub Pages
internal/config/          leitura e validacao de configuracao
internal/server/          servidor HTTP com timeouts e graceful shutdown
internal/transport/http/  rotas, renderizacao, handlers e middlewares HTTP
internal/blog/            tipos e contratos iniciais do dominio de blog
internal/platform/        adaptadores de infraestrutura compartilhados
content/articles/         textos Markdown do blog
content/notes/            notas curtas em Markdown
public/images/            imagens referenciadas por artigos em /images/*
web/static/               assets publicos, como CSS
web/templates/            templates HTML da aplicacao
migrations/               migracoes futuras de banco de dados
configs/                  configuracoes versionaveis por ambiente
docs/adr/                 decisoes arquiteturais
scripts/                  automacoes locais
```

## Publicando conteudo 

Os artigos longos ficam em `content/articles/**/*.md`. A subpasta e livre, entao voce pode organizar por ano e mes:

```text
content/articles/2026/05/meu-artigo.md
content/articles/2026/04/outro-artigo.md
```

Cada artigo vira `/blog/{slug}`. O slug vem do nome do arquivo ou de `slug` no frontmatter:

```md
---
title: "Meu artigo"
summary: "Resumo curto para listas e SEO."
author: "Guilherme Portella"
publishedAt: "2026-05-04"
tags:
  - Go
  - arquitetura
---

## Primeira secao

Texto do artigo.
```

O corpo dos artigos aceita Markdown padrao, GFM, tabelas, quebras de linha, HTML controlado, imagens, video/audio, emojis via Twemoji e formulas com KaTeX (`$inline$` ou `$$bloco$$`). O HTML final passa por sanitizacao antes de ser renderizado, e os headings `h2`/`h3` recebem ids para alimentar o sumario da pagina.

Antes de publicar, `make content-lint` valida frontmatter, datas, slugs duplicados e corpo minimo dos artigos e notas.

As notas curtas ficam em `content/notes/**/*.md`:

```text
content/notes/2026/05/minha-nota.md
```

Notas usam `tag` como pino de filtro em `/notas`. Se `tag` nao existir, entram no pino `nota`.

```md
---
title: "Minha nota"
tag: "rotina"
date: "2026-05-04"
---

Texto curto da nota.
```

## Configuracao

Copie as variaveis de `.env.example` para o ambiente do processo quando necessario. O projeto nao carrega arquivos `.env` automaticamente para evitar dependencia externa no bootstrap.

## Qualidade e seguranca

`make ci` roda formatacao, lint de conteudo, verificacoes de seguranca, analise estatica, testes com race detector, limites minimos de cobertura, build e export.

As intencoes de evolucao e os criterios de qualidade ficam em `docs/evolucao-e-qualidade.md`.

O [mapa de regras de negócio e testes](docs/regras-de-negocio-e-testes.md) relaciona
os arquivos críticos, os contratos protegidos e as lacunas de cobertura.

Comandos complementares:

```sh
make test-shuffle
make cover
make cover-check
make lighthouse
make semgrep
make zap
make docker-prune
```

`make lighthouse` gera `dist/`, sobe um servidor estatico local e executa Lighthouse CI nas paginas inicial, blog, um artigo e projetos. Os relatorios ficam em `tmp/lighthouse/`. O workflow `.github/workflows/lighthouse.yml` executa o mesmo gate em pull requests e pushes para `main`.
`make semgrep` usa uma instalacao local do Semgrep quando existir, ou Docker como fallback. `make zap` sobe o servidor local, executa OWASP ZAP baseline via Docker e grava os relatórios em `tmp/zap/`.
`make docker-prune` remove imagens, containers, redes e cache Docker nao usados, util depois de rodadas com ferramentas em container.

## Publicacao no GitHub Pages

O GitHub Pages publica arquivos estaticos, entao o servidor Go nao roda em producao nesse modo. Para publicar, o comando abaixo renderiza as rotas HTML e copia os assets para `dist/`:

```sh
make export
```

O workflow `.github/workflows/pages.yml` valida o projeto, gera `dist/`, envia o artefato do Pages e publica quando houver push na branch `main`. O workflow `.github/workflows/ci.yml` roda as mesmas validacoes em `main`, `dev` e pull requests para `main`.

Configuracoes iniciais sugeridas no repositorio:

- Em Settings > Pages, selecione GitHub Actions como source.
- Em Settings > Environments, mantenha o ambiente `github-pages` com as protecoes desejadas.
- Para Project Pages, o workflow assume automaticamente `/<nome-do-repositorio>` quando `SITE_BASE_PATH` nao estiver definido.
- `SITE_URL` define a origem absoluta usada em `sitemap.xml`, `robots.txt` e `feed.xml`.
- O export tambem gera `feed.xml` com os artigos publicados para leitores RSS.
- Se este site for publicado como User Pages ou com dominio proprio na raiz, configure a variavel do repositorio `SITE_BASE_PATH` como `/`.
- Mantenha segredos fora do repo; o deploy atual nao precisa de secrets.

## Publicacao na Vercel

O arquivo `vercel.json` configura o projeto como um site estatico: durante o build,
o comando de instalacao adiciona Go a imagem e `scripts/vercel-build.sh` seleciona
explicitamente a toolchain corrigida exigida pelo `go.mod`, baixa os modulos e
executa o exportador. O conteudo gerado em `dist/` e publicado pela CDN da
Vercel. Nao selecione o preset `Go` no painel; use `Other` ou deixe o
`vercel.json` controlar as configuracoes do projeto.

O build define `GOSUMDB=sum.golang.org` para verificar o checksum da toolchain
baixada. Nao configure `GOSUMDB=off` nas variaveis do projeto na Vercel.

Para que sitemap, robots e feed apontem para o dominio de producao, configure
`SITE_URL=https://www.guilhermeportella.com.br` na Vercel (esse tambem e o valor
padrao do exportador). Remova qualquer override antigo para o dominio GitHub Pages.
`SITE_BASE_PATH` deve ficar vazio para um dominio servido
na raiz. Configure `NASA_API_KEY` no ambiente Production da Vercel; a chave fica
restrita ao build. A integracao e opcional por padrao (`NASA_DATA_REQUIRED=false`):
se a NASA continuar indisponivel apos as tentativas, o export registra um aviso
e publica o restante do site. A secao APOD mostra um aviso de indisponibilidade
quando nao ha dados locais no navegador.
Depois de adicionar ou alterar `NASA_API_KEY`, execute um novo deploy para
regenerar os arquivos JSON da APOD com a configuracao atualizada.
Para impedir publicacoes sem os dados da NASA, configure `NASA_DATA_REQUIRED=true`
no ambiente da Vercel. Remova essa variavel ou defina `false` para permitir
publicacoes durante falhas da API.

## SEO e identidade

O dominio canonico de producao e `https://www.guilhermeportella.com.br`.
As paginas, imagens sociais e artigos apontam para esse dominio. A pagina
`/about/` publica `ProfilePage` com uma entidade `Person`, identificada por
`https://www.guilhermeportella.com.br/about/#person`. Os artigos de Guilherme
Portella referenciam essa identidade e exibem um link de autoria para o perfil.
Os perfis externos usados em `sameAs` tambem estao visiveis na pagina Sobre.

O `robots.txt` gerado permite rastreamento para todos os agentes, incluindo
Googlebot, Bingbot e OAI-SearchBot. Regras da hospedagem ou de firewall devem ser
verificadas separadamente. Permitir acesso nao garante indexacao ou citacoes.

Depois da publicacao:

- Confirme que o ambiente nao sobrescreve `SITE_URL` com o dominio antigo.
- Confira canonical, `og:url`, JSON-LD, `/robots.txt`, `/sitemap.xml` e `/feed.xml`
  no dominio publico; os testes do exportador validam o padrao de producao.
- Configure na hospedagem redirecionamentos permanentes das variantes do dominio
  para o endereco oficial, preservando caminho e query. O dominio antigo do
  GitHub Pages exige configuracao propria; alterar canonical nao cria redirects.
- No Google Search Console, verifique a propriedade do dominio, envie o sitemap
  e inspecione a home, `/about/` e um artigo. Confira a canonical escolhida pelo
  Google e a elegibilidade para recursos de IA disponiveis na conta.
- No Bing Webmaster Tools, envie o mesmo sitemap e acompanhe indexacao e citacoes.
- Compare impressoes e cliques pelo nome e por temas tecnicos em periodos de
  28 dias. Registre a data da publicacao para acompanhar a evolucao.

As configuracoes de contas, DNS e redirecionamentos acima nao sao alteradas pelo
exportador. `SITE_URL` personaliza sitemap, robots e feed; por si so, nao troca
as canonicals dos templates. Ao migrar novamente de dominio, atualize tambem
os metadados, a identidade e o frontmatter dos artigos.

## Arquitetura

As decisoes arquiteturais ficam em `docs/adr/`.

- `docs/evolucao-e-qualidade.md`: intencoes de evolucao, guardrails de qualidade e proximos passos sugeridos.
- `docs/adr/0001-estrutura-inicial-do-projeto.md`: estrutura inicial do projeto.
- `docs/adr/0002-home-com-templates-go.md`: primeira Home renderizada por templates Go.
- `docs/adr/0003-conteudo-markdown-sanitizado.md`: artigos e notas em Markdown com frontmatter e HTML sanitizado.
- `docs/adr/0004-export-estatico-para-github-pages.md`: export de rotas HTML, assets, sitemap, robots e feed para GitHub Pages.
- `docs/adr/0005-integracoes-client-side-com-apis-publicas.md`: integracoes frontend com APIs publicas, dados pregerados e CSP explicita.
- [ADR 0006 — Nitro Pascal](docs/adr/0006-nitro-pascal.md) descreve o atalho de teclado, a compilação no navegador, o isolamento da execução e os testes da IDE.

## Rotas

- `GET /`
- `GET /404`
- `GET /about`
- `GET /privacidade` (política de privacidade)
- `GET /cookies` (política de cookies e armazenamento no navegador)
- `GET /astronomia`
- `GET /articles` (atalho para o arquivo de textos)
- `GET /blog`
- `GET /blog/{slug}`
- `GET /curiosidades`
- `GET /curiosidades/rick-and-morty`
- `GET /erro`
- `GET /feed.xml` (gerado no export estatico)
- `GET /rick-morty`
- `GET /rick-morty/personagem/{id}`
- `GET /rick-morty/local/{id}`
- `GET /rick-morty/episodio/{id}`
- `GET /games` (atalho para jogos)
- `GET /jogos`
- `GET /jogos/{slug}`
- `GET /notas`
- `GET /projects` (atalho para projetos)
- `GET /projetos`
- `GET /robots.txt` (gerado no export estatico)
- `GET /sitemap.xml` (gerado no export estatico)
- `GET /service-worker.js`
- `GET /static/*`
- `GET /healthz`
- `GET /readyz`

## Preferencias de cookies

Players Spotify e YouTube ficam bloqueados ate a autorizacao em Preferencias de cookies.
Aceitar ou recusar salva uma escolha versionada no navegador por 180 dias. O rodape
permite alterar a escolha; revogar remove os players ativos e sincroniza outras abas.
Sem JavaScript, o Spotify fica disponivel apenas por links externos. Essa escolha
nao controla as APIs, imagens externas ou o armazenamento funcional de jogos e cache.
Execute `make test-consent` para verificar o comportamento do controle.

## Temas visuais

O cabecalho tem um botao com o tema atual que abre uma **galeria de temas** (`<dialog>`
modal) com um cartao por tema: **Claro** (visual original), **Vice City** (padrao; roxo,
rosa e laranja neon) e **Escuro** (neutro, baixo brilho). Cada cartao traz um mini-mockup
de pagina; passar o mouse ou focar (setas do teclado) aplica uma **previa ao vivo** na
pagina, e clicar confirma e fecha. Fechar sem escolher (Esc, fundo ou botao) descarta a
previa. A escolha fica em `localStorage` (`gp:theme:v1`, apenas o nome do tema) e
sincroniza entre abas. `web/static/js/theme.js` e carregado sem `defer` antes do CSS para
evitar flash do tema errado e valida o valor salvo contra uma lista fixa.

- `web/static/css/themes.css`: tokens de cada tema escuro (`html[data-theme]`).
- `web/static/css/themes-overrides.css`: troca de cores literais por tokens, escopada em
  `html[data-dark]`. O tema claro nao e afetado.
- `web/static/css/components/theme-switch.css`: estilo do gatilho, da galeria e dos
  cartoes (os mockups usam cores fixas para continuarem fieis durante a previa).

Para adicionar um tema, inclua o nome em `THEMES` (`theme.js`), um cartao
(`data-theme-option` e `data-theme-name`) em `site_header.html`, as variaveis do mockup
em `theme-switch.css` e um bloco `html[data-theme="..."]` em `themes.css`. Em componentes
novos, prefira tokens (`var(--stone-900)`, `var(--surface-solid)`) a cores fixas.
Execute `node --test scripts/tests/theme.test.cjs` para verificar o comportamento.

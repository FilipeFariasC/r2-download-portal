# r2-download-portal

Reverse proxy de listagem e download para um bucket **Cloudflare R2 privado**,
implementado como Cloudflare Worker com binding nativo de R2.

## Funcionalidades

- Lista todos os arquivos e diretórios do bucket a partir do caminho acessado.
- Diretórios aparecem primeiro, depois arquivos; ambos em ordem alfabética
  Unicode (`0-9`, `A-Z`, `a-z`).
- Clique em um arquivo faz o download (`Content-Disposition: attachment`).
- Clique em um diretório abre a subpágina correspondente (mesmo worker, com o
  caminho como prefixo).
- Caminhos inexistentes retornam **404 NOT FOUND**.
- Breadcrumb no padrão `/abc/123/def` → `Título > abc > 123 > def`, com links
  para as pastas anteriores e o último item como texto.
- Respostas de listagem e downloads com cache de **30 minutos**.
- Título da página configurável via env (`SITE_TITLE`), com `<title>` no
  formato `${og:title} · ${og:site_name}`.
- Metadados Open Graph/Twitter (`og:title`, `og:site_name`, `twitter:title`,
  `og:image`/`twitter:image` = favicon), configuráveis via `OG_TITLE` e
  `OG_SITE_NAME`.
- Idiomas configuráveis: `DEFAULT_LANGUAGE` define o padrão; valores
  localizados usam `KEY_<LOCALE>` (ex.: `PT_BR`), com fallback para o idioma
  padrão e para o valor base.
- CSS servido por Workers Static Assets (`public/styles.css`).

## Requisitos

- [mise](https://mise.jdx.dev/) para provisionar as ferramentas do projeto.
- Conta Cloudflare com R2 habilitado.

## Setup

```bash
mise install       # instala as ferramentas definidas em .mise.toml
pnpm install
cp wrangler.toml.example wrangler.toml  # config local (ignorada pelo git)
```

### Tarefas do mise

```bash
mise run install       # pnpm install
mise run dev           # Worker local (R2 emulado)
mise run dev:remote    # Worker local usando o R2 remoto
mise run lint
mise run format
mise run format:check
mise run test
mise run typecheck
mise run ci            # simula o pipeline do GitLab (test + SAST + secrets)
mise run sast          # opengrep
mise run secret-detection # betterleaks
mise run deploy
```

As tarefas usam o `wrangler.toml` da raiz por padrão. Para usar outro arquivo,
passe `-c`/`--config` normalmente; os argumentos são repassados ao Wrangler:

```bash
mise run deploy -c outro.wrangler.toml --dry-run
```

## Configuração

Copie o template e ajuste os valores:

```bash
cp wrangler.toml.example wrangler.toml
```

`wrangler.toml` é ignorado pelo git; `wrangler.toml.example` é o template
versionado.

```toml
name = "r2-download-portal"          # nome do Worker
[[r2_buckets]]
binding = "BUCKET"
bucket_name = "r2-download-portal"   # bucket R2 usado por esta implantação

[vars]
DEFAULT_LANGUAGE = "en"              # idioma padrão (fallback)

SITE_TITLE = "R2 Download Portal"    # fallback
SITE_TITLE_EN = "R2 Download Portal" # inglês
SITE_TITLE_PT_BR = "Portal de Downloads" # pt-BR

BUCKET_NAME = "Example"              # fallback
BUCKET_NAME_EN = "Example"           # inglês
BUCKET_NAME_PT_BR = "Exemplo"        # pt-BR

# Metadados sociais (Open Graph/Twitter)
OG_TITLE = "R2 Download Portal"      # fallback; padrão = nome da página
OG_TITLE_EN = "R2 Download Portal"   # inglês
OG_TITLE_PT_BR = "Portal de Downloads" # pt-BR

OG_SITE_NAME = "R2 Download Portal"  # fallback; padrão = SITE_TITLE
OG_SITE_NAME_EN = "R2 Download Portal"
OG_SITE_NAME_PT_BR = "Portal de Downloads"
```

Os valores localizados usam a chave `KEY_<LOCALE>`, onde `<LOCALE>` é o idioma
em maiúsculas com `-` trocado por `_` (ex.: `pt-BR` → `PT_BR`, `en-US` →
`EN_US`). A resolução é:

```
env[KEY_<LOCALE>] → env[KEY_<DEFAULT_LANGUAGE>] → env[KEY] → padrão
```

Assim é possível adicionar qualquer idioma (ex.: `OG_SITE_NAME_FR_FR`) sem
alterar o código. O `<title>` é montado como `${og:title} · ${og:site_name}`.

### Secrets

Credenciais **não** ficam no código nem no `wrangler.toml`. Use Worker
secrets:

```bash
pnpm exec wrangler secret put NOME_DO_SECRET
```

> A listagem/download via binding nativo de R2 não exige access keys. Use
> secrets para qualquer credencial adicional (ex.: autenticação de acesso ao
> portal).

## Desenvolvimento

```bash
pnpm dev
```

## Testes

Toda nova feature deve vir com testes (ver `AGENTS.md`).

```bash
pnpm test
pnpm typecheck
pnpm format:check
```

## Qualidade de código

O projeto usa ESLint (flat config), Prettier e EditorConfig.

```bash
pnpm lint          # verifica o código
pnpm lint:fix      # corrige problemas automaticamente
pnpm format        # formata com Prettier
pnpm format:check  # verifica formatação
```

## CI local (GitLab)

O pipeline do GitLab (`.gitlab-ci.yml`) executa:

- **test** — `pnpm typecheck && pnpm lint && pnpm format:check && pnpm test`
- **sast** — OpenGrep (template `Jobs/SAST.gitlab-ci.yml`)
- **secret_detection** — Secret Detection (template
  `Jobs/Secret-Detection.gitlab-ci.yml`)

O mesmo pipeline pode ser simulado localmente:

```bash
mise run ci
```

O comando executa, em sequência:

- `ci:test` — `pnpm typecheck && pnpm lint && pnpm format:check && pnpm test`
- `sast` — `opengrep scan --config auto`
- `secret-detection` — `betterleaks detect --source .`

As ferramentas `opengrep` e `betterleaks` são provisionadas pelo `mise install`.

## Deploy

Com o `wrangler.toml` local criado:

```bash
mise run deploy
# ou
pnpm run deploy
```

`wrangler.toml` é o arquivo padrão do Wrangler; para usar outro, passe
`-c`/`--config` (veja acima).

## Replicar para outro bucket / implantação

Como o projeto usa binding nativo de R2, cada implantação aponta para um
bucket via `wrangler.toml`:

1. Clone o repositório.
2. Copie o template: `cp wrangler.toml.example wrangler.toml`.
3. Altere `name` (nome do Worker) e `bucket_name` (bucket R2) em
   `wrangler.toml`.
4. Ajuste `[vars]` (`DEFAULT_LANGUAGE`, `SITE_TITLE`, `BUCKET_NAME`,
   `OG_TITLE`, `OG_SITE_NAME` e variantes `KEY_<LOCALE>`).
5. Configure os secrets necessários com `wrangler secret put`.
6. Rode `pnpm install` e `pnpm run deploy`.

## Estrutura

```
.
├── .gitlab-ci.yml       # pipeline (test + SAST + secrets)
├── .mise.toml           # ferramentas e tarefas do projeto
├── AGENTS.md            # regras do projeto (testes obrigatórios)
├── LICENSE              # MIT
├── README.md
├── eslint.config.js
├── package.json
├── pnpm-lock.yaml
├── public/
│   ├── favicon.ico
│   └── styles.css
├── src/
│   ├── i18n.ts
│   ├── index.ts
│   ├── lib.ts
│   └── render.ts
├── tests/
│   ├── assets.test.ts
│   ├── ci.test.ts
│   ├── i18n.test.ts
│   ├── index.test.ts
│   └── lib.test.ts
└── wrangler.toml.example  # template; wrangler.toml é local/ignorado
```

## Licença

MIT — veja [LICENSE](./LICENSE).

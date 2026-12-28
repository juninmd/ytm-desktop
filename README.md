<div align="center">

<img src=".github/assets/icon.svg" alt="" width="96" height="96" />

# YTM Desktop

**Cliente desktop de YouTube Music para quem já vive no modelo do Spotify.**<br/>
Tauri 2 + React 19: catálogo e áudio reais no app; no navegador, um catálogo simulado para revisão offline.

[![CI](https://github.com/juninmd/ytm-desktop/actions/workflows/ci.yml/badge.svg)](https://github.com/juninmd/ytm-desktop/actions/workflows/ci.yml)
[![Security Scan](https://github.com/juninmd/ytm-desktop/actions/workflows/security.yml/badge.svg)](https://github.com/juninmd/ytm-desktop/actions/workflows/security.yml)
[![License](https://img.shields.io/github/license/juninmd/ytm-desktop)](LICENSE)

<br/>

<img src="docs/screenshots/04-playing-queue.png" alt="Tela inicial em modo demonstração, com uma faixa tocando: biblioteca à esquerda, carrosséis no meio, fila à direita e barra de reprodução na base" width="860" />

</div>

Cliente desktop de YouTube Music (protótipo) em **Tauri 2 + React 19 + Tailwind 4**, para quem já tem
no dedo o modelo de interação do Spotify: shell denso de três painéis, player com fila, busca,
biblioteca e letras. No app desktop, o catálogo e o áudio são reais (InnerTube + `yt-dlp`, ambos
implementados em Rust); no navegador, a interface cai para um catálogo simulado embutido, para ser
revisada offline e sem credenciais.

> Projeto pessoal, sem vínculo com Google, YouTube ou Spotify.

## Índice

- [Funcionalidades](#funcionalidades)
- [O que é real e o que não é](#o-que-é-real-e-o-que-não-é)
- [Arquitetura](#arquitetura)
- [Requisitos](#requisitos)
- [Instalação](#instalação)
- [Configuração](#configuração)
- [Uso](#uso)
- [Atalhos de teclado](#atalhos-de-teclado)
- [Testes, lint e build](#testes-lint-e-build)
- [Gates de CI](#gates-de-ci)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Screenshots](#screenshots)
- [Terminal](#terminal)
- [Notas de design](#notas-de-design)
- [Acessibilidade](#acessibilidade)
- [Advisories conhecidos](#advisories-conhecidos)
- [Segurança](#segurança)
- [Limitações conhecidas](#limitações-conhecidas)
- [Documentação](#documentação)
- [Contribuição](#contribuição)
- [Licença](#licença)

## Funcionalidades

- Player com fila, shuffle, repetição e volume; máquina de estados em um único reducer.
- Áudio real: cada faixa é resolvida por `yt-dlp` em uma URL de stream, com cache até expirar e
  prefetch da próxima faixa.
- Catálogo YouTube Music (home, busca, álbuns, playlists e páginas de artista) sem precisar de conta.
- Busca com as abas do player web (músicas, álbuns, artistas, playlists).
- Autoplay/rádio: ao fim da fila, o rádio da faixa a continua (configurável na fila).
- Biblioteca pessoal (playlists, músicas curtidas, álbuns salvos) ao conectar o cookie do navegador.
- Curtir faixa com escrita na conta (otimista, com rollback); apenas local sem a biblioteca conectada.
- **Seu som**: quanto você ouviu em 7 ou 30 dias, o que mais tocou, em que horário, e o histórico
  dia a dia. *Tocadas recentemente* aparece no início. Fica só neste computador.
- Letras sincronizadas estilo karaokê via [LRCLIB](https://lrclib.net), com texto simples do YouTube
  Music como fallback.
- Downloads offline com `yt-dlp`, tocados do disco pelo protocolo `asset`.
- Mídia em segundo plano e teclas de mídia pela Media Session API.
- Sessão restaurada **pausada** na próxima abertura (fila, faixa atual e posição).
- Interface bilíngue (pt-BR / inglês); a troca também muda o idioma dos dados do catálogo (`hl`).
- Login por OAuth 2.0 Device Flow no Rust; sair revoga a concessão, limpa o cookie da biblioteca e descarta o cache de streams.
- Fila editável: *Tocar a seguir*, *Adicionar à fila*, remover, reordenar (arrastando ou pelo menu),
  *Limpar fila* e *Ir para o álbum/artista*, por um menu de clique direito em qualquer faixa.
- Timer de sono (5 a 60 min com fade de 10 s, ou ao fim da faixa) e velocidade de 0,5× a 2× com tom
  preservado.
- Transição sem pausas (gapless) e crossfade de 3 a 12 s entre faixas.
- Modo mini (protótipo): a janela encolhe para uma faixa de 420×150, fixável acima das outras, com
  lista "a seguir" opcional e controles que podem esconder até passar o mouse.
- Letra em modo cinema (`c`): a letra sincronizada em tela cheia, com a linha atual ampliada.
- Detalhes da faixa, selo de disponível offline e atalhos de teclado visíveis nas dicas dos controles.

## O que é real e o que não é

| Área | Status |
|---|---|
| Transporte, fila, shuffle, repetição, volume | Máquina de estados real; no desktop dirige um `<audio>` real |
| Áudio | **Real**: cada faixa é resolvida por `yt-dlp` em um stream tocável. Enquanto ela carrega a barra espera; se não puder tocar, o app diz o motivo e vai para a próxima (para depois de três seguidas). Um stream que expirou é buscado de novo, no ponto em que estava |
| Mídia em segundo plano e teclas de mídia | **Real**: a Media Session API alimenta o overlay do SO e as teclas |
| Catálogo (home, busca, álbum/playlist) | **Real** (InnerTube) no desktop; o preview filtra um catálogo simulado embutido |
| Capas | Thumbnails reais quando a resposta traz; senão, uma capa gerada a partir de hash |
| Busca | **Real** no desktop, com as abas de resultado do player web |
| Páginas de artista | **Real**: nome, músicas principais e as linhas do artista |
| Autoplay / rádio | **Real**: ao fim da fila o rádio da faixa continua (liga/desliga na fila) |
| Cache de stream | URLs resolvidas ficam em cache até expirar; a próxima faixa é pré-buscada |
| Downloads offline | **Real**: a faixa é salva em disco com `yt-dlp` e tocada do arquivo, sem rede |
| Sessão | Fila, faixa atual e posição são restauradas **pausadas** na próxima abertura |
| Idioma | Interface bilíngue (pt-BR / inglês); a troca também muda o idioma do catálogo (`hl`) |
| Login | **Real**: OAuth 2.0 Device Flow no Rust contra o Google; sair revoga a concessão |
| Biblioteca pessoal | **Real** com o cookie do navegador conectado: o InnerTube exige `Cookie` + `SAPISIDHASH`, não bearer token |
| Curtir | **Real** com a biblioteca conectada (otimista, com rollback); só local sem ela |
| Letras | **Real**, sincronizadas via LRCLIB (linha atual destacada, clique para buscar); sem tempo, usa o texto oficial do YouTube Music. Abrir o painel envia artista/título/álbum ao LRCLIB; nada é enviado com o painel fechado e nada é persistido |
| Fila editável | **Real**: tocar a seguir, adicionar, remover, reordenar, limpar e pular, pelo menu de contexto e pelo painel da fila; a sessão é salva **em ordem de reprodução**, então edições e shuffle sobrevivem ao reinício |
| Velocidade | **Real**: 0,5× a 2× no elemento de áudio com tom preservado, lembrada entre aberturas |
| Seu som | **Real**: conta o tempo em que saiu som (metade da faixa ou 30 s para valer uma vez; trechos pulados e o transporte simulado ficam de fora). As últimas 5000 audições ficam no `localStorage` e nada é enviado; *Apagar histórico* remove tudo |
| Timer de sono | **Real**: 5 a 60 min (o volume some nos últimos 10 s) ou *ao fim desta faixa*, imposto no reducer |
| Gapless e crossfade | **Real**: a próxima faixa é resolvida e carregada num segundo `<audio>`, sem pausa na troca; com crossfade de 3 a 12 s os dois se sobrepõem em curva de potência igual. Pausar, buscar ou pular durante a sobreposição a cancela ou a adota sem falha. Não vale para repetir uma faixa, parada do timer de sono ou faixa ainda não carregada |
| Letra em cinema | **Real**: a letra sincronizada como palco em janela cheia (capa grande, linha atual ampliada, fundo desfocado da capa, clique para buscar), com tela cheia |
| Detalhes da faixa | **Real**: o que o catálogo informa (artista, álbum, ano, duração, reproduções) e o tamanho offline; campo que o catálogo não trouxe é omitido, nunca inventado |
| Modo mini | **Protótipo**: a janela nativa encolhe para 420×150 (fixável acima das outras), volta ao tamanho e à posição anteriores e reabre onde foi deixada, se o ponto ainda estiver num monitor conectado. Verificado na janela real: `1320×860 → 420×150 → 1320×860`. `Ctrl Shift M` |
| Armazenamento de token/cookie | Cofre de credenciais do SO via `keyring` (Windows Credential Manager / Keychain / Secret Service) |
| Preview no navegador (`npm run dev`) | Catálogo simulado + transporte simulado, rotulados como tal na interface |

## Arquitetura

```mermaid
flowchart LR
  subgraph Webview["Webview (React, src/)"]
    App["App.tsx"] --> Hooks["hooks/<br/>usePlayer, useCatalog, useAuth"]
    Hooks --> LibMusic["lib/music.ts"]
    Hooks --> LibAuth["lib/auth.ts"]
  end
  subgraph Rust["Backend Rust (src-tauri/src/)"]
    Inner["innertube.rs"]
    Stream["stream.rs"]
    Auth["auth.rs"]
    Down["downloads.rs"]
    Lyrics["lyrics.rs"]
    Cookies["browser_cookies.rs"]
  end
  LibMusic -- "invoke (IPC)" --> Inner
  LibMusic -- "invoke (IPC)" --> Stream
  LibMusic -- "invoke (IPC)" --> Down
  LibMusic -- "invoke (IPC)" --> Lyrics
  LibAuth -- "invoke (IPC)" --> Auth
  LibAuth -- "invoke (IPC)" --> Cookies
  Inner --> YTM[("YouTube Music<br/>InnerTube")]
  Stream --> YTDLP[["yt-dlp"]]
  Down --> YTDLP
  Cookies --> YTDLP
  Lyrics --> LRCLIB[("LRCLIB")]
  Auth --> Google[("Google OAuth<br/>Device Flow")]
  Auth --> Vault[("Cofre do SO<br/>keyring")]
```

No navegador (`npm run dev`), `lib/music.ts` e `lib/auth.ts` trocam o IPC por versões simuladas
(`data/catalog.ts`), e nada acima do Rust é exercitado.

- **Catálogo**: `src-tauri/src/innertube.rs` fala com a API InnerTube `WEB_REMIX` do YouTube Music
  (`/youtubei/v1/search`, `/browse`). Home, busca e páginas de álbum/playlist são extraídas da árvore
  de renderers e entregues ao webview como JSON simples. Busca e navegação funcionam **sem conta**.
- **Áudio**: `src-tauri/src/stream.rs` transforma o `videoId` em uma URL direta de tempo limitado via
  `yt-dlp`. O `<audio>` do webview a consome com range requests; os eventos `timeupdate` / `ended`
  alimentam o mesmo reducer que o transporte simulado usa.
- **Biblioteca pessoal**: além do cookie, exige um `SAPISIDHASH` por requisição. É o único ponto que
  pede algo ao usuário, na tela **Biblioteca**: escolher o navegador onde a conta está aberta (o
  `yt-dlp` lê o cookie dele) ou colar o header `Cookie` de uma aba autenticada de
  `music.youtube.com`. Ele é guardado só no cofre do SO, pelo Rust, e nunca entra no `localStorage`.
- **Autenticação**: detalhes em [docs/authentication.md](docs/authentication.md) (em inglês). O
  refresh token é escrito só pelo Rust, só no cofre do SO; nunca entra no webview. A construção do
  `SAPISIDHASH` está em `src-tauri/src/auth.rs`.

## Requisitos

- Node.js 24 (versão usada no CI) e npm.
- Rust estável (com `rustfmt` e `clippy`) e os pré-requisitos do Tauri 2 para o seu SO (no Windows,
  WebView2).
- [`yt-dlp`](https://github.com/yt-dlp/yt-dlp) no `PATH` para áudio real e downloads:

  | Sistema | Comando |
  |---|---|
  | Windows | `winget install yt-dlp.yt-dlp` |
  | macOS | `brew install yt-dlp` |
  | Linux | `pipx install yt-dlp` (o pacote da distribuição costuma estar velho demais para o YouTube) |

  O resolvedor procura `$YTM_YTDLP`, depois um binário `yt-dlp` ao lado do app, depois o `PATH`.
  Se não achar, o player mostra `simulado` na barra de reprodução e cai para o transporte simulado em
  vez de falhar: nada é falsificado em silêncio.

## Instalação

```bash
npm ci
```

## Configuração

Só o app desktop fala com o Google e o YouTube. Para o login real é preciso o seu próprio cliente
OAuth do tipo *TVs and Limited Input devices*, informado por variáveis de ambiente (nunca
commitadas):

| Variável | Para quê |
|---|---|
| `YTM_GOOGLE_CLIENT_ID` | ID do cliente OAuth do Device Flow |
| `YTM_GOOGLE_CLIENT_SECRET` | Segredo do cliente OAuth do Device Flow |
| `YTM_YTDLP` | Caminho opcional para o binário `yt-dlp` |
| `YTM_LIVE` | `1` liga os testes Rust que acessam os serviços reais (opt-in) |

No terminal, elas valem só para aquela janela. Para o app instalado, veja como deixá-las fixas no Windows, no
macOS e no Linux em [`docs/authentication.md`](docs/authentication.md#configuration).

Sem as duas primeiras, a tela de login informa exatamente o que falta, em vez de falhar em silêncio.

A **região do catálogo** (rodapé da barra lateral) define as faixas disponíveis, as paradas e o que o
início sugere. Vem do idioma do sistema (`pt-BR` = Brasil) e pode ser trocada; vai como `gl` em cada
requisição ao InnerTube.

## Uso

**1. Revisar a interface no navegador** (catálogo e áudio simulados, sem credenciais):

```bash
npm run dev
```

Abre em `http://localhost:1420/`. A interface rotula o catálogo e o transporte como simulados.

**2. Rodar o app desktop real:**

```powershell
$env:YTM_GOOGLE_CLIENT_ID     = "<seu-client-id>"
$env:YTM_GOOGLE_CLIENT_SECRET = "<seu-client-secret>"
npm run tauri dev
```

Abre a janela nativa 1320x860 com catálogo e áudio reais. Saída não verificada (exige conta Google e
cliente OAuth).

**3. Build de produção:**

```bash
npm run build && npm run tauri build
```

Saída do passo `npm run build` (verificada), seguida do bundle do Tauri:

```text
dist/index.html                   0.63 kB │ gzip:   0.38 kB
dist/assets/index-E_N6oP5q.css  522.40 kB │ gzip:  82.15 kB
dist/assets/dpi-BrN5eLD8.js       2.31 kB │ gzip:   0.55 kB
dist/assets/window-Ct9dK-3k.js   13.48 kB │ gzip:   3.47 kB
dist/assets/index-Ch-vm0Aj.js   435.55 kB │ gzip: 133.46 kB
✓ built in 1.03s
```

**4. Testes unitários:**

```bash
npm test
```

```text
 Test Files  18 passed (18)
      Tests  155 passed (155)
```

## Atalhos de teclado

`?` (ou o botão de teclado na barra superior) abre a lista completa no app. Os atalhos também aparecem
nas dicas dos controles.

| Tecla | Ação |
|---|---|
| `Espaço` | Tocar / pausar |
| `←` `→` | Voltar / avançar 5 s |
| `↑` `↓` | Volume ±5 % (a roda do mouse sobre o volume faz o mesmo) |
| `n` / `p`, `Ctrl` `→` / `←` | Próxima / faixa anterior |
| `m` | Mudo |
| `l` ou `Alt` `Shift` `B` | Curtir a faixa atual |
| `s` / `r` | Embaralhar / alternar repetição |
| `[` / `]` | Mais lento / mais rápido |
| `q` ou `Alt` `Shift` `Q` | Mostrar ou ocultar a fila (no modo mini, a lista da faixa) |
| `y` / `c` | Letra no painel / letra em modo cinema |
| `/`, `Ctrl` `K` ou `Ctrl` `L` | Ir para a busca |
| `Alt` `←` / `→`, ou os botões laterais do mouse | Voltar / avançar entre páginas |
| `Ctrl` `Shift` `M` | Alternar o modo mini |

Ignorados enquanto você digita em um campo. Um botão com foco mantém `Espaço` e `Enter`, e um slider
com foco mantém as setas, então o resto do mapa continua valendo depois de clicar num controle. Com um
menu ou diálogo aberto, os atalhos globais ficam de lado.

## Testes, lint e build

```bash
npm run build                                   # tsc (strict) + vite build
npm test                                        # Vitest: reducer, fila, crossfade, atalhos, timer, formatação, posicionamento e merge do catálogo
cargo fmt --check --manifest-path src-tauri/Cargo.toml
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D clippy::all
cargo test --manifest-path src-tauri/Cargo.toml --lib

# Voltados ao navegador: exigem build servido e o Chromium do Playwright.
npx playwright install chromium
npm run preview &   # porta 4173
npm run screenshots # 01-08 e 23, preview simulado; falha em qualquer erro de console
npm run e2e         # UI em modo desktop contra um backend Rust simulado
```

Não há linter JS/TS separado: o `tsc --strict` do build cobre a tipagem, e `rustfmt` + `clippy` cobrem
o Rust. A suíte Rust é offline e determinística. Dois testes exercitam o serviço **real** (busca,
browse e home no InnerTube; uma URL de áudio real via `yt-dlp`) e são opt-in para o CI continuar
hermético:

```bash
cd src-tauri && YTM_LIVE=1 cargo test --lib
```

`tools/screenshots.mjs` gera `01` a `08` e `23` contra o build de produção e sai com erro em qualquer erro de
console. `tools/e2e.mjs` injeta um `__TAURI_INTERNALS__.invoke` falso antes de o app carregar, então
`isDesktop()` é verdadeiro e a UI **exclusiva do desktop** roda contra um stub: afirma que o
catálogo real renderiza, que o banner de `yt-dlp` ausente aparece, que a biblioteca conectada carrega,
que a busca devolve faixas do backend e que um like chega a `music_rate`. Também exercita o menu de contexto, a fila, a velocidade, o timer de sono, o crossfade, os detalhes, o
cinema da letra, o modo mini e os atalhos. Gera `10` a `22`. No fim, `tools/e2e-playback.mjs` serve arquivos WAV
gerados e confere, com áudio tocando de verdade, se o que a barra mostra é o que o som faz.
`09-native-window.png` é uma captura avulsa do binário em execução (`cargo build`, depois
`PrintWindow` na janela), por isso mostra a moldura real da janela.

## Gates de CI

Os gates de segurança e validação vêm dos workflows reutilizáveis do
[`juninmd/base-actions`](https://github.com/juninmd/base-actions), sempre referenciados por `@main`:

| Workflow | Guardrail | O que checa |
|---|---|---|
| `central-validate.yml` | `reusable-validate.yml@main` | Validação central de pull requests (build, lint, testes, audit e segredos) |
| `security.yml` | `reusable-security-scan.yml@main` | Varredura de segredos no histórico git (Gitleaks + TruffleHog) em push para `main`, semanal (cron pré-existente) e manual |
| `sast.yml` | `reusable-sast.yml@main` | Análise estática do filesystem (TruffleHog, Trivy, Semgrep e zizmor; `fail-semgrep: false` no primeiro ciclo) em push para `main`/`master` e manual |
| `comments-scan.yml` | `reusable-comments-scan.yml@main` | Segredos em issues, PRs, comentários, reviews e releases; gatilhos de evento (`issue_comment`, `issues`, `pull_request_review`, `pull_request_review_comment`) + `workflow_dispatch`, sem cron |
| `ci.yml` (`verify`, Windows) | Pipeline próprio | `npm ci`, `npm run build` (tsc + vite), `npm test` (Vitest), e2e com backend simulado, `cargo fmt --check`, `cargo clippy -D clippy::all`, `cargo test --lib` |

Higiene dos workflows: `permissions` mínimo no topo (`contents: read`, mais `issues: read` e
`pull-requests: read` no job do `comments-scan`), `timeout-minutes` em jobs com runner, `concurrency`
com `cancel-in-progress: true` nos workflows com `pull_request` e actions de terceiros fixadas por SHA
completo de commit com a tag no comentário. Release Drafter não se aplica: o repositório não mantém
releases próprias nem configuração de `release-drafter`.

## Estrutura do projeto

```text
src/
  App.tsx                  shell: gate de auth, roteamento de views, atalhos
  types.ts                 modelo de domínio, sem React
  data/catalog.ts          catálogo simulado embutido (só no preview do navegador)
  hooks/useAuth.tsx        máquina de estados do device flow
  hooks/useCatalog.tsx     store do catálogo: InnerTube real ou o simulado
  hooks/usePlayer.tsx      reducer + sink <audio> real (com gapless/crossfade) + Media Session
  hooks/playerReducer.ts   máquina de estados pura do player (testada)
  hooks/useSleepTimer.ts   contagem com fade de volume, ou "ao fim da faixa"
  hooks/useShortcuts.ts    liga o mapa de teclado (lib/shortcuts.ts) uma única vez
  hooks/useListening.ts    alimenta e lê o histórico de audição
  hooks/useMiniMode.ts     estado do modo mini + redimensionar/restaurar a janela nativa
  hooks/useLyrics.ts       letra da faixa atual + linha ativa (painel e cinema compartilham)
  hooks/useDragReorder.ts  reordenação da fila por ponteiro (toque, mouse e Escape)
  hooks/useViewHistory.ts  voltar e avançar, com a busca e a rolagem de cada página
  hooks/useNavigation.tsx  navegação compartilhada para menus de contexto
  hooks/usePlayCollection.ts  resolve e toca uma coleção ainda não carregada
  lib/auth.ts              fronteira IPC do Tauri + fallback de navegador
  lib/music.ts             fronteira IPC de catálogo/stream/rate + fallback de navegador
  lib/catalog.ts           merge puro de catálogo (testado)
  lib/region.ts            regiões do catálogo e a escolha salva (testado)
  lib/latest.ts            guarda "último request vence" para cargas assíncronas
  lib/i18n.tsx             interface bilíngue (pt-BR / inglês)
  lib/cover.ts             capa determinística a partir de hash
  lib/viewHistory.ts       pilha de páginas visitadas (testado)
  lib/shortcuts.ts         tabela tecla -> comando; também alimenta a ajuda no app
  lib/playbackError.ts     erro do yt-dlp -> motivo legível (testado)
  lib/downloadRuns.ts      downloads em andamento, um por faixa em qualquer tela (testado)
  lib/crossfade.ts         curvas de sobreposição e regra de início (testado)
  lib/listening.ts         do ponteiro de reprodução a tempo ouvido, e os totais (testado)
  lib/listeningStore.ts    histórico salvo no localStorage (testado)
  lib/sleepTimer.ts        contas do timer (testado)
  lib/format.ts            tempo, duração, tamanho e pluralização (testado)
  lib/miniPlacement.ts     posição lembrada do modo mini e checagem de monitores (testado)
  lib/motion.ts            respeita prefers-reduced-motion em rolagens programáticas
  lib/fullscreen.ts        tela cheia nativa do modo cinema
  lib/miniWindow.ts        redimensiona/restaura a janela nativa no modo mini
  lib/cn.ts                composição de classes
  components/              Sidebar, TopBar, HomeView, CollectionView, ArtistView, SearchView,
                           LibraryView, ListeningView, DownloadsView, LibraryCookieForm, TrackTable,
                           PlayerBar, QueuePanel, PlaybackOptions, MiniPlayer, Cover,
                           CollectionCard, LyricsPanel, LyricsCinema, TrackInfoDialog,
                           ShortcutsDialog, ui/Menu, ui/Modal, ui/Slider, ui/IconButton
src-tauri/src/
  auth.rs                  device flow, cofre de token e cookie, assinatura SAPISIDHASH
  innertube.rs             cliente real do catálogo (search/browse/home/library/rate)
  browser_cookies.rs       lê o cookie store do navegador via yt-dlp
  lyrics.rs                letras sincronizadas (LRCLIB) com fallback em texto simples
  downloads.rs             downloads offline (yt-dlp para disco + índice)
  stream.rs                resolução de áudio real via yt-dlp
  process.rs               spawn de ferramentas sem console + timeout com kill
tools/screenshots.mjs      harness Playwright que gerou as imagens de preview
tools/e2e-playback.mjs     áudio real no elemento <audio>, chamado pelo e2e
tools/e2e.mjs              harness Playwright da UI desktop (backend simulado)
vitest.config.ts           configuração dos testes unitários
```

Stack: **Tauri 2** (backend Rust, binário de release enxuto, sem Chromium embutido: usa o WebView2 do
sistema), **React 19** + **TypeScript 7** (strict, sem router nem biblioteca de estado), **Vite 8**,
**Tailwind 4** (tokens `@theme` CSS-first, plugin do Vite), **lucide-react** (ícones) e `reqwest` /
`sha1` / `keyring` no lado Rust.

## Screenshots

Catálogo e faixas inventados, gerados por `npm run screenshots` e `npm run e2e`:

| | |
|---|---|
| ![Login](docs/screenshots/01-signin.png)<br/>**Login** · entrada com Google ou modo demonstração | ![Código do dispositivo](docs/screenshots/02-device-code.png)<br/>**Código do dispositivo** · fluxo de login no preview |
| ![Home](docs/screenshots/03-home.png)<br/>**Início** · carrosséis de álbuns e playlists | ![Tocando e fila](docs/screenshots/04-playing-queue.png)<br/>**Tocando e fila** · faixa atual e próximas |
| ![Álbum](docs/screenshots/05-album.png)<br/>**Álbum** · página de álbum | ![Biblioteca](docs/screenshots/06-library.png)<br/>**Biblioteca** · coleção do usuário |
| ![Busca](docs/screenshots/07-search.png)<br/>**Busca** · resultados por aba | ![Menu de contexto](docs/screenshots/17-desktop-context-menu.png)<br/>**Menu de contexto** · fila, álbum, detalhes |
| ![Timer de sono](docs/screenshots/18-desktop-sleep-timer.png)<br/>**Timer de sono** · contagem regressiva | ![Atalhos](docs/screenshots/19-desktop-shortcuts.png)<br/>**Atalhos** · lista completa no app |
| ![Modo mini](docs/screenshots/20-desktop-mini-mode.png)<br/>**Modo mini** · faixa de 420×150 | ![Modo mini com fila](docs/screenshots/21-desktop-mini-queue.png)<br/>**Mini com fila** · lista "a seguir" |
| ![Letra em cinema](docs/screenshots/22-desktop-lyrics-cinema.png)<br/>**Letra em cinema** · palco em tela cheia | ![Seu som](docs/screenshots/23-your-sound.png)<br/>**Seu som** · quanto você ouviu na semana e o que mais tocou |

A janela Tauri de verdade no Windows, numa versão anterior da interface:

![Janela nativa](docs/screenshots/09-native-window.png)

## Terminal

Não se aplica: é um app desktop com interface gráfica, sem CLI própria. Os comandos de desenvolvimento
são os de `npm run`/`cargo` acima.

## Notas de design

Declaradas antes do primeiro componente, porque o brief era "inspirado no Spotify":

> Interface de produto desktop de alta densidade para quem já vive no Spotify. Shell escuro, um único
> acento quente de vermelho YouTube (`#ff3d5a`), superfícies geradas em vez de fotográficas.
> Dials: **variância 4 / movimento 4 / densidade 7**.

Excluídos de propósito: gradientes roxos de hero, glassmorphism em tudo, tudo em formato pílula, fundos
creme, palavras de destaque em itálico. O acento aparece só onde merece atenção: marca, navegação
ativa, ações de tocar, faixa atual e corações curtidos.

A capa é um gradiente em malha determinístico derivado do id do lançamento, com uma grade tênue por
cima, para parecer capa impressa. Mesma entrada, mesma capa, em toda abertura, sem assets binários e
sem depender de rede.

## Acessibilidade

Papéis semânticos na tabela de faixas, `aria-label` em todo controle só com ícone, um único anel de
foco visível no app inteiro, anúncios `aria-live` na troca de faixa, `prefers-reduced-motion`
respeitado e alcance por teclado para as duas ações de cada card. O contraste mira WCAG AA em texto
e controles.

## Advisories conhecidos

O `Cargo.lock` atual resolve `glib` 0.22.11 (Tauri 2.13.1). O advisory antigo de `glib` 0.18.5
(`VariantStrIter`, corrigido na 0.20.0) não se aplica mais ao lockfile; o Dependabot e o
`security.yml` continuam acompanhando novas advisories.

## Segurança

- Tokens e cookies são guardados só pelo Rust, só no cofre do SO (`keyring`); nunca entram no `localStorage`.
- O refresh token nunca entra no webview.
- Segredos OAuth vêm de variáveis de ambiente e não são commitados.
- A CSP de `src-tauri/tauri.conf.json` e o escopo do `assetProtocol` não são afrouxados (regra em [AGENTS.md](AGENTS.md)).
- Modelo de ameaças e fluxo completo em [docs/authentication.md](docs/authentication.md).

## Limitações conhecidas

> [!NOTE]
> O login real exige um cliente OAuth do tipo *TVs and Limited Input devices* seu, em `YTM_GOOGLE_CLIENT_ID` e `YTM_GOOGLE_CLIENT_SECRET`. Sem eles, a tela de login informa o que falta.

- O preview do navegador usa catálogo e transporte simulados; nenhum dado real chega a ele.
- Catálogo, busca e áudio dependem da API InnerTube do YouTube Music e do `yt-dlp`. Nenhuma das duas é uma API pública estável: mudanças do lado do YouTube podem quebrar a extração.
- A biblioteca pessoal depende do cookie da conta, importado do navegador ou colado à mão. Ele deixa de funcionar quando a sessão do navegador expira.
- Importar do Chrome ou do Edge exige o navegador fechado e pode falhar nas versões recentes, que protegem os cookies (App-Bound Encryption). O Firefox costuma funcionar direto.
- Sem `yt-dlp` no `PATH`, o player cai para o transporte simulado e rotula isso na barra de reprodução.
- Letras: ao abrir o painel, artista, título e álbum são enviados ao LRCLIB. Com o painel fechado, nada é enviado.
- Os testes Rust que tocam serviços reais são opt-in (`YTM_LIVE=1`) e não rodam no CI.

## Documentação

| Documento | O que tem |
|---|---|
| 🔐 [Autenticação](docs/authentication.md) | Device Flow implementado, modelo de ameaças do armazenamento, configuração e preview do navegador (em inglês) |

## Contribuição

- README e documentação em pt-BR; código, identificadores e commits em inglês.
- Regras para agentes, fronteiras e gates de CI estão em [AGENTS.md](AGENTS.md).
- Antes de abrir PR, rode `npm run build`, `npm test` e os comandos `cargo` de [Testes, lint e build](#testes-lint-e-build).

## Licença

MIT. Veja [LICENSE](LICENSE).

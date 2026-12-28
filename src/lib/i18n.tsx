import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { setDataLocale } from "./music";

/**
 * A tiny, typed i18n layer.
 *
 * `pt` is the source of truth for the key set; `en` is typed against it, so a
 * missing translation is a compile error. Values may carry `{name}` placeholders
 * that `t` fills in.
 *
 * Switching the language also switches the *data* language: the catalogue is
 * served by YouTube Music, and `set_locale` tells the Rust client which `hl` to
 * send, so titles and shelf names come back in the chosen language too.
 */

export type Locale = "pt" | "en";

export const LANGUAGES: { id: Locale; label: string }[] = [
  { id: "pt", label: "Português" },
  { id: "en", label: "English" },
];

const pt = {
  "nav.home": "Início",
  "nav.listening": "Seu som",
  "nav.library": "Biblioteca",
  "nav.downloads": "Baixados",
  "nav.badge": "protótipo",
  "nav.menu": "Navegação",
  "nav.yourLibrary": "Sua biblioteca",
  "nav.searchLibrary": "Buscar na biblioteca",
  "nav.createPlaylist": "Criar playlist",
  "nav.signOut": "Sair da conta",
  "nav.connectHint": "Conecte o cookie em Biblioteca para ver suas playlists.",
  "nav.playlistRow": "Playlist · {count} faixas",
  "nav.albumRow": "{kind} · {artist}",
  "nav.liked": "Músicas curtidas",
  "nav.open": "Abrir {title}",
  "nav.play": "Tocar {title}",

  "top.back": "Voltar",
  "top.forward": "Avançar",
  "top.search": "Buscar no catálogo",
  "top.clearSearch": "Limpar busca",
  "top.showQueue": "Mostrar fila",
  "top.hideQueue": "Ocultar fila",
  "top.demo": "Modo demonstração",
  "top.placeholder": "Músicas, artistas, álbuns ou podcasts",

  "home.morning": "Bom dia",
  "home.afternoon": "Boa tarde",
  "home.evening": "Boa noite",
  "home.loading": "Carregando o catálogo…",
  "home.error": "Não foi possível carregar o catálogo",
  "home.recent": "Tocadas recentemente",
  "home.showAll": "Mostrar tudo",
  "common.retry": "Tentar de novo",

  "library.title": "Sua biblioteca",
  "library.count": "{playlists} playlists · {albums} álbuns e singles",
  "library.filterAll": "Tudo",
  "library.filterPlaylists": "Playlists",
  "library.filterAlbums": "Álbuns",
  "library.empty": "Nada nesta categoria ainda.",

  "listening.title": "Seu som",
  "listening.empty":
    "Ouça algumas músicas e volte aqui: esta página mostra quanto você ouviu, o que mais tocou e o histórico dia a dia.",
  "listening.range7": "7 dias",
  "listening.range30": "30 dias",
  "listening.quietRange": "Nada tocou neste período. O histórico está logo abaixo.",
  "listening.moreThan": "{time} a mais que nos {count} dias anteriores",
  "listening.lessThan": "{time} a menos que nos {count} dias anteriores",
  "listening.chart": "Tempo ouvido por dia",
  "listening.artist": "Artista mais ouvido",
  "listening.peak": "Você ouve mais",
  "listening.peakLate": "De madrugada",
  "listening.peakMorning": "De manhã",
  "listening.peakAfternoon": "À tarde",
  "listening.peakEvening": "À noite",
  "listening.peakHour": "pico por volta de {hour}h",
  "listening.streak": "Sequência",
  "listening.streakDetail": "seguidos com música",
  "listening.streakOne": "com música",
  "listening.total": "{count} música tocada",
  "listening.totals": "{count} músicas tocadas",
  "listening.day": "{count} dia",
  "listening.days": "{count} dias",
  "listening.top": "O que mais tocou",
  "listening.playTop": "Tocar as mais ouvidas",
  "listening.play": "{count} vez",
  "listening.plays": "{count} vezes",
  "listening.history": "Histórico",
  "listening.today": "Hoje",
  "listening.yesterday": "Ontem",
  "listening.more": "Mostrar mais",
  "listening.local": "Fica só neste computador.",
  "listening.clear": "Apagar histórico",
  "listening.clearConfirm": "Apagar tudo? Clique de novo",

  "search.title": "Resultados para “{query}”",
  "search.artists": "Artistas",
  "search.collections": "Coleções",
  "search.tracks": "Faixas",
  "search.empty": "Nenhum resultado para “{query}”",
  "search.emptyHint": "Verifique a grafia ou tente outro termo.",
  "search.failed": "A busca falhou",
  "search.loadMore": "Carregar mais",
  "search.loading": "Buscando…",
  "search.filterAll": "Tudo",
  "search.filterSongs": "Músicas",
  "search.filterAlbums": "Álbuns",
  "search.filterArtists": "Artistas",
  "search.filterPlaylists": "Playlists",
  "common.tracks": "{count} faixas",
  "common.track": "{count} faixa",

  "collection.loading": "Carregando coleção…",
  "collection.loadingFailed": "Não foi possível abrir esta coleção",
  "collection.loadingFailedHint": "Verifique a conexão e tente de novo.",
  "collection.tracksFailed": "Não foi possível carregar as faixas.",
  "collection.empty": "Esta coleção ainda não tem faixas.",
  "collection.play": "Tocar {title}",
  "collection.shuffle": "Embaralhar",
  "collection.like": "Curtir coleção",
  "collection.unlike": "Remover das curtidas",
  "collection.download": "Baixar coleção",
  "collection.downloading": "Baixando coleção",
  "collection.downloadFailed": "{count} faixas não puderam ser baixadas: {titles}.",
  "collection.downloadFailedMore": "{count} faixas não puderam ser baixadas: {titles} e mais {rest}.",

  "format.album": "Álbum",
  "format.ep": "EP",
  "format.single": "Single",
  "format.playlist": "Playlist",
  "format.artist": "Artista",

  "track.index": "#",
  "track.title": "Título",
  "track.album": "Álbum",
  "track.plays": "Reproduções",
  "track.duration": "Duração",
  "track.table": "Faixas",
  "track.play": "Tocar {title}",
  "track.like": "Curtir {title}",
  "track.unlike": "Remover {title} das curtidas",
  "track.download": "Baixar {title}",
  "track.downloaded": "{title} já está baixada",
  "track.empty": "Nada por aqui ainda.",
  "track.downloadFailed": "Não foi possível baixar {title}.",

  "player.nothing": "Nenhuma faixa selecionada",
  "player.nothingHint": "Escolha algo na sua biblioteca",
  "player.openArtist": "Buscar {artist}",
  "player.like": "Curtir",
  "player.unlike": "Remover das curtidas",
  "player.showLyrics": "Mostrar letra",
  "player.hideLyrics": "Ocultar letra",
  "player.showQueue": "Mostrar fila",
  "player.hideQueue": "Ocultar fila",
  "player.shuffle": "Embaralhar",
  "player.previous": "Faixa anterior",
  "player.pause": "Pausar",
  "player.play": "Tocar",
  "player.next": "Próxima faixa",
  "player.repeatOne": "Repetir: uma faixa",
  "player.repeatAll": "Repetir: tudo",
  "player.repeatOff": "Repetir: desligado",
  "player.position": "Posição da faixa",
  "player.volume": "Volume",
  "player.unmute": "Ativar som",
  "player.mute": "Silenciar",
  "player.engineReal": "áudio real",
  "player.engineSim": "simulado",
  "player.engineLoading": "carregando",
  "player.engineFailed": "sem áudio",
  "player.engineRealTitle": "Reproduzindo áudio real resolvido pelo yt-dlp",
  "player.engineSimTitle": "Transporte simulado: nenhum áudio real está tocando",
  "player.engineLoadingTitle": "Buscando o áudio desta faixa",
  "player.engineFailedTitle": "O áudio desta faixa não carregou. Aperte tocar para tentar de novo",
  "player.failed": "“{title}” não tocou: {cause}.",
  "player.failedSkipped": "“{title}” não tocou: {cause}. Indo para a próxima.",
  "player.failedInARow": "{count} faixas seguidas não tocaram. A última: {cause}.",
  "player.causeUnavailable": "não está mais disponível no YouTube Music",
  "player.causeRegion": "não está liberada na sua região",
  "player.causePrivate": "é um vídeo privado ou só para membros",
  "player.causeAge": "o YouTube pede confirmação de idade",
  "player.causeRefused": "o YouTube recusou o acesso, tente de novo em alguns minutos ou atualize o yt-dlp",
  "player.causeOutdated": "o yt-dlp não achou o áudio, atualize-o com yt-dlp -U",
  "player.causeNetwork": "sem conexão com o YouTube",
  "player.causeStream": "o áudio parou de responder",
  "player.causeUnknown": "o áudio não pôde ser carregado",
  "player.likeFailed": "Não foi possível salvar a curtida na conta.",

  "queue.title": "Fila de reprodução",
  "queue.close": "Fechar fila",
  "queue.autoplay": "Reprodução automática",
  "queue.autoplayOn": "Continua com o rádio quando a fila acaba",
  "queue.autoplayOff": "Para ao fim da fila",
  "queue.now": "Tocando agora",
  "queue.next": "A seguir",
  "queue.empty": "A fila está vazia.",
  "queue.nothingNext": "Nada na sequência. Ative o modo aleatório ou escolha outra coleção.",
  "track.more": "Mais opções para {title}",
  "track.offlineBadge": "Disponível offline",

  "info.title": "Detalhes da faixa",
  "info.close": "Fechar detalhes",
  "info.artist": "Artista",
  "info.album": "Álbum",
  "info.year": "Ano",
  "info.duration": "Duração",
  "info.plays": "Reproduções",
  "info.offline": "Offline",
  "info.offlineYes": "Baixada · {size}",
  "info.offlineNo": "Não baixada",
  "info.id": "ID do vídeo",

  "menu.play": "Tocar",
  "menu.playNow": "Tocar agora",
  "menu.details": "Detalhes da faixa",
  "menu.goAlbum": "Ir para o álbum",
  "menu.goArtist": "Ir para o artista",
  "menu.playNext": "Tocar a seguir",
  "menu.addToQueue": "Adicionar à fila",
  "menu.download": "Baixar",
  "menu.moveUp": "Subir na fila",
  "menu.moveDown": "Descer na fila",
  "menu.remove": "Remover da fila",

  "queue.addedNext": "“{title}” toca a seguir",
  "queue.addedNextMany": "{count} faixas tocam a seguir",
  "queue.addedLast": "“{title}” foi para a fila",
  "queue.addedLastMany": "{count} faixas foram para a fila",
  "queue.clear": "Limpar fila",
  "queue.drag": "Arrastar para reordenar {title}",
  "queue.more": "Mais opções para {title}",

  "xfade.title": "Transição entre faixas",
  "xfade.button": "Transição entre faixas: {value}",
  "xfade.off": "Sem sobreposição (sem pausas)",
  "xfade.seconds": "Sobrepor {count} segundos",
  "xfade.short": "{count} s",

  "speed.title": "Velocidade",
  "speed.button": "Velocidade de reprodução: {rate}×",
  "speed.normal": "Normal",
  "speed.changed": "Velocidade {rate}×",

  "sleep.title": "Timer de sono",
  "sleep.button": "Timer de sono",
  "sleep.minutes": "{count} minutos",
  "sleep.endOfTrack": "Ao fim desta faixa",
  "sleep.off": "Desligar o timer",
  "sleep.armedMinutes": "Pausa em {time}",
  "sleep.armedTrack": "Pausa ao fim da faixa",
  "sleep.fired": "Timer de sono: a música foi pausada.",

  "mini.enter": "Modo mini",
  "mini.exit": "Voltar ao modo completo",
  "mini.pin": "Manter sobre as outras janelas",
  "mini.unpin": "Soltar das outras janelas",
  "mini.windowFailed": "Não foi possível redimensionar a janela.",
  "mini.autoHideOn": "Ocultar os controles até passar o mouse",
  "mini.autoHideOff": "Mostrar os controles sempre",

  "cinema.title": "Letra em modo cinema",
  "cinema.open": "Modo cinema da letra",
  "cinema.close": "Sair do modo cinema",
  "cinema.fullscreen": "Tela cheia",
  "cinema.exitFullscreen": "Sair da tela cheia",

  "keys.title": "Atalhos de teclado",
  "keys.cinema": "Letra em modo cinema",
  "keys.mini": "Alternar o modo mini",
  "keys.open": "Atalhos de teclado",
  "keys.close": "Fechar atalhos",
  "keys.toggle": "Tocar ou pausar",
  "keys.seekBack": "Voltar 5 segundos",
  "keys.seekForward": "Avançar 5 segundos",
  "keys.previous": "Faixa anterior",
  "keys.next": "Próxima faixa",
  "keys.volumeUp": "Aumentar o volume",
  "keys.volumeDown": "Diminuir o volume",
  "keys.mute": "Silenciar",
  "keys.like": "Curtir a faixa atual",
  "keys.shuffle": "Embaralhar",
  "keys.repeat": "Alternar repetição",
  "keys.speedDown": "Reduzir a velocidade",
  "keys.speedUp": "Aumentar a velocidade",
  "keys.queue": "Mostrar ou ocultar a fila",
  "keys.lyrics": "Mostrar ou ocultar a letra",
  "keys.search": "Ir para a busca",
  "keys.back": "Voltar para a página anterior",
  "keys.forward": "Avançar para a próxima página",
  "keys.help": "Abrir esta lista",

  "lyrics.title": "Letra",
  "lyrics.close": "Fechar letra",
  "lyrics.empty": "Escolha uma faixa para ver a letra.",
  "lyrics.synced": "Sincronizada",
  "lyrics.plain": "Sem sincronia",
  "lyrics.source": "Letras via LRCLIB (lrclib.net) — artista, título e álbum são enviados para a busca.",

  "artist.topTracks": "{count} faixas em destaque",
  "artist.topTracksOne": "{count} faixa em destaque",
  "artist.empty": "Nenhuma música em destaque.",

  "downloads.title": "Baixados",
  "downloads.count": "{count} faixas · {size} no disco",
  "downloads.countOne": "{count} faixa · {size} no disco",
  "downloads.empty": "Nada baixado ainda. Use o botão de download em uma faixa para ouvi-la sem internet.",
  "downloads.remove": "Remover {title} dos baixados",
  "downloads.removeFailed": "Não foi possível remover {title}.",

  "cookie.title": "Conectar a biblioteca do YouTube Music",
  "cookie.intro":
    "A busca e o catálogo já funcionam. Para ver as suas playlists, curtidas e álbuns salvos, a API privada do YouTube Music exige o Cookie do navegador — ela não aceita o token do login.",
  "cookie.browserHeading": "Ler direto do navegador",
  "cookie.browserHint":
    "Usa o yt-dlp para ler os cookies de uma sessão já autenticada. No Chrome/Edge, feche o navegador antes — ele trava o banco de cookies enquanto está aberto; o Firefox lê direto.",
  "cookie.readFromBrowser": "Ler do navegador",
  "cookie.manual": "Ou cole o cookie manualmente",
  "cookie.manualHint":
    "Copie o cabeçalho Cookie de qualquer requisição a music.youtube.com em uma aba autenticada.",
  "cookie.save": "Salvar cookie",
  "cookie.connected": "Conectado",
  "cookie.disconnect": "Desconectar",
  "cookie.footnote":
    "O valor fica no cofre do sistema operacional, nunca no localStorage. No Chrome/Edge, feche o navegador para a leitura automática; o Firefox funciona com ele aberto.",
  "cookie.read": "Cookies lidos do {browser} ({count}).",

  "signin.title": "Entrar no YTM Desktop",
  "signin.intro":
    "Conecte a conta do Google para carregar playlists, curtidas e histórico. Nenhuma senha é digitada neste app.",
  "signin.failed": "Não foi possível entrar",
  "signin.continue": "Continuar com o Google",
  "signin.or": "ou",
  "signin.demo": "Explorar em modo demonstração",
  "signin.scope": "Escopo solicitado:",
  "signin.storage": "O token fica no cofre do sistema operacional, nunca no localStorage",
  "signin.awaiting": "Aguardando autorização",
  "signin.confirm": "Confirme no navegador",
  "signin.confirmHint":
    "Abrimos o Google em uma aba. Digite o código abaixo para autorizar este dispositivo.",
  "signin.deviceCode": "Código do dispositivo",
  "signin.copy": "Copiar",
  "signin.copied": "Copiado",
  "signin.expires": "Expira em {time} · intervalo de consulta {interval}s",
  "signin.open": "Abrir {host}",
  "signin.cancel": "Cancelar",
  "signin.granted": "Conta conectada",
  "signin.grantedHint": "Carregando sua biblioteca…",
  "signin.hero": "Sua música, em um app que é seu.",
  "signin.heroIntro":
    "Player nativo construído com Tauri 2, React 19 e Tailwind 4. A mesma biblioteca do YouTube Music, sem aba do navegador.",
  "signin.feature1": "Biblioteca, playlists e curtidas carregadas da sua conta",
  "signin.feature2": "Login pelo Google com código de dispositivo — sem senha no app",
  "signin.feature3": "Toca em segundo plano com controles nativos do sistema",
  "signin.footer": "Binário de ~8 MB · sem Electron · WebView2 do sistema",
  "signin.simulated":
    "Pré-visualização no navegador: o fluxo de dispositivo está simulado. No app Tauri, as mesmas chamadas chegam ao backend Rust.",
  "auth.denied": "Autorização recusada nesta conta.",
  "auth.expired": "O código expirou. Gere um novo para continuar.",
  "auth.revokeTitle": "Sessão encerrada só neste computador",
  "auth.revokeFailed":
    "O Google não confirmou a revogação do acesso. Para garantir, remova o YTM Desktop em {url}.",

  "app.loading": "Carregando o player",
  "app.noAudio": "Áudio real indisponível:",
  "app.noAudioBody":
    "o yt-dlp não foi encontrado, então o transporte está simulado (sem som). Instale-o com winget install yt-dlp.yt-dlp e reabra o app para tocar de verdade.",
  "app.playing": "Tocando {title}, de {artist}",
  "app.dismiss": "Fechar aviso",
  "app.language": "Idioma",
  "app.region": "Região do catálogo",
} as const;

export type MessageKey = keyof typeof pt;

const en: Record<MessageKey, string> = {
  "nav.home": "Home",
  "nav.listening": "Your sound",
  "nav.library": "Library",
  "nav.downloads": "Downloads",
  "nav.badge": "prototype",
  "nav.menu": "Navigation",
  "nav.yourLibrary": "Your library",
  "nav.searchLibrary": "Search your library",
  "nav.createPlaylist": "Create playlist",
  "nav.signOut": "Sign out",
  "nav.connectHint": "Connect the cookie in Library to see your playlists.",
  "nav.playlistRow": "Playlist · {count} tracks",
  "nav.albumRow": "{kind} · {artist}",
  "nav.liked": "Liked music",
  "nav.open": "Open {title}",
  "nav.play": "Play {title}",

  "top.back": "Back",
  "top.forward": "Forward",
  "top.search": "Search the catalogue",
  "top.clearSearch": "Clear search",
  "top.showQueue": "Show queue",
  "top.hideQueue": "Hide queue",
  "top.demo": "Demo mode",
  "top.placeholder": "Songs, artists, albums or podcasts",

  "home.morning": "Good morning",
  "home.afternoon": "Good afternoon",
  "home.evening": "Good evening",
  "home.loading": "Loading the catalogue…",
  "home.error": "Could not load the catalogue",
  "home.recent": "Recently played",
  "home.showAll": "Show all",
  "common.retry": "Try again",

  "library.title": "Your library",
  "library.count": "{playlists} playlists · {albums} albums and singles",
  "library.filterAll": "All",
  "library.filterPlaylists": "Playlists",
  "library.filterAlbums": "Albums",
  "library.empty": "Nothing in this category yet.",

  "listening.title": "Your sound",
  "listening.empty":
    "Listen to some music and come back: this page shows how much you listened, what played the most and the history day by day.",
  "listening.range7": "7 days",
  "listening.range30": "30 days",
  "listening.quietRange": "Nothing played in this period. The history is just below.",
  "listening.moreThan": "{time} more than in the {count} days before",
  "listening.lessThan": "{time} less than in the {count} days before",
  "listening.chart": "Time listened per day",
  "listening.artist": "Most played artist",
  "listening.peak": "You listen the most",
  "listening.peakLate": "Late at night",
  "listening.peakMorning": "In the morning",
  "listening.peakAfternoon": "In the afternoon",
  "listening.peakEvening": "In the evening",
  "listening.peakHour": "peaking at {hour}:00",
  "listening.streak": "Streak",
  "listening.streakDetail": "in a row with music",
  "listening.streakOne": "with music",
  "listening.total": "{count} song played",
  "listening.totals": "{count} songs played",
  "listening.day": "{count} day",
  "listening.days": "{count} days",
  "listening.top": "What played the most",
  "listening.playTop": "Play the most played",
  "listening.play": "{count} play",
  "listening.plays": "{count} plays",
  "listening.history": "History",
  "listening.today": "Today",
  "listening.yesterday": "Yesterday",
  "listening.more": "Show more",
  "listening.local": "Stays on this computer only.",
  "listening.clear": "Delete history",
  "listening.clearConfirm": "Delete everything? Click again",

  "search.title": "Results for “{query}”",
  "search.artists": "Artists",
  "search.collections": "Collections",
  "search.tracks": "Tracks",
  "search.empty": "No results for “{query}”",
  "search.emptyHint": "Check the spelling or try another term.",
  "search.failed": "The search failed",
  "search.loadMore": "Load more",
  "search.loading": "Searching…",
  "search.filterAll": "All",
  "search.filterSongs": "Songs",
  "search.filterAlbums": "Albums",
  "search.filterArtists": "Artists",
  "search.filterPlaylists": "Playlists",
  "common.tracks": "{count} tracks",
  "common.track": "{count} track",

  "collection.loading": "Loading collection…",
  "collection.loadingFailed": "Could not open this collection",
  "collection.loadingFailedHint": "Check the connection and try again.",
  "collection.tracksFailed": "Could not load the tracks.",
  "collection.empty": "This collection has no tracks yet.",
  "collection.play": "Play {title}",
  "collection.shuffle": "Shuffle",
  "collection.like": "Like collection",
  "collection.unlike": "Remove from liked",
  "collection.download": "Download collection",
  "collection.downloading": "Downloading collection",
  "collection.downloadFailed": "{count} tracks could not be downloaded: {titles}.",
  "collection.downloadFailedMore": "{count} tracks could not be downloaded: {titles} and {rest} more.",

  "format.album": "Album",
  "format.ep": "EP",
  "format.single": "Single",
  "format.playlist": "Playlist",
  "format.artist": "Artist",

  "track.index": "#",
  "track.title": "Title",
  "track.album": "Album",
  "track.plays": "Plays",
  "track.duration": "Duration",
  "track.table": "Tracks",
  "track.play": "Play {title}",
  "track.like": "Like {title}",
  "track.unlike": "Remove {title} from liked",
  "track.download": "Download {title}",
  "track.downloaded": "{title} is already downloaded",
  "track.empty": "Nothing here yet.",
  "track.downloadFailed": "Could not download {title}.",

  "player.nothing": "No track selected",
  "player.nothingHint": "Pick something from your library",
  "player.openArtist": "Search for {artist}",
  "player.like": "Like",
  "player.unlike": "Remove from liked",
  "player.showLyrics": "Show lyrics",
  "player.hideLyrics": "Hide lyrics",
  "player.showQueue": "Show queue",
  "player.hideQueue": "Hide queue",
  "player.shuffle": "Shuffle",
  "player.previous": "Previous track",
  "player.pause": "Pause",
  "player.play": "Play",
  "player.next": "Next track",
  "player.repeatOne": "Repeat: one track",
  "player.repeatAll": "Repeat: all",
  "player.repeatOff": "Repeat: off",
  "player.position": "Track position",
  "player.volume": "Volume",
  "player.unmute": "Unmute",
  "player.mute": "Mute",
  "player.engineReal": "real audio",
  "player.engineSim": "simulated",
  "player.engineLoading": "loading",
  "player.engineFailed": "no audio",
  "player.engineRealTitle": "Playing real audio resolved by yt-dlp",
  "player.engineSimTitle": "Simulated transport: no real audio is playing",
  "player.engineLoadingTitle": "Fetching the audio for this track",
  "player.engineFailedTitle": "This track's audio did not load. Press play to try again",
  "player.failed": "“{title}” did not play: {cause}.",
  "player.failedSkipped": "“{title}” did not play: {cause}. Skipping to the next one.",
  "player.failedInARow": "{count} tracks in a row did not play. The last one: {cause}.",
  "player.causeUnavailable": "it is no longer available on YouTube Music",
  "player.causeRegion": "it is not available in your region",
  "player.causePrivate": "it is private or for members only",
  "player.causeAge": "YouTube asks to confirm your age",
  "player.causeRefused": "YouTube refused access, try again in a few minutes or update yt-dlp",
  "player.causeOutdated": "yt-dlp found no audio, update it with yt-dlp -U",
  "player.causeNetwork": "no connection to YouTube",
  "player.causeStream": "the audio stopped responding",
  "player.causeUnknown": "the audio could not be loaded",
  "player.likeFailed": "Could not save the like to your account.",

  "queue.title": "Play queue",
  "queue.close": "Close queue",
  "queue.autoplay": "Autoplay",
  "queue.autoplayOn": "Continues with the radio when the queue ends",
  "queue.autoplayOff": "Stops at the end of the queue",
  "queue.now": "Now playing",
  "queue.next": "Up next",
  "queue.empty": "The queue is empty.",
  "queue.nothingNext": "Nothing queued. Turn on shuffle or pick another collection.",
  "track.more": "More options for {title}",
  "track.offlineBadge": "Available offline",

  "info.title": "Track details",
  "info.close": "Close details",
  "info.artist": "Artist",
  "info.album": "Album",
  "info.year": "Year",
  "info.duration": "Duration",
  "info.plays": "Plays",
  "info.offline": "Offline",
  "info.offlineYes": "Downloaded · {size}",
  "info.offlineNo": "Not downloaded",
  "info.id": "Video ID",

  "menu.play": "Play",
  "menu.playNow": "Play now",
  "menu.details": "Track details",
  "menu.goAlbum": "Go to album",
  "menu.goArtist": "Go to artist",
  "menu.playNext": "Play next",
  "menu.addToQueue": "Add to queue",
  "menu.download": "Download",
  "menu.moveUp": "Move up in queue",
  "menu.moveDown": "Move down in queue",
  "menu.remove": "Remove from queue",

  "queue.addedNext": "“{title}” plays next",
  "queue.addedNextMany": "{count} tracks play next",
  "queue.addedLast": "“{title}” added to the queue",
  "queue.addedLastMany": "{count} tracks added to the queue",
  "queue.clear": "Clear queue",
  "queue.drag": "Drag to reorder {title}",
  "queue.more": "More options for {title}",

  "xfade.title": "Track transition",
  "xfade.button": "Track transition: {value}",
  "xfade.off": "No overlap (gapless)",
  "xfade.seconds": "Overlap {count} seconds",
  "xfade.short": "{count} s",

  "speed.title": "Speed",
  "speed.button": "Playback speed: {rate}×",
  "speed.normal": "Normal",
  "speed.changed": "Speed {rate}×",

  "sleep.title": "Sleep timer",
  "sleep.button": "Sleep timer",
  "sleep.minutes": "{count} minutes",
  "sleep.endOfTrack": "At the end of this track",
  "sleep.off": "Turn off the timer",
  "sleep.armedMinutes": "Pauses in {time}",
  "sleep.armedTrack": "Pauses at the end of the track",
  "sleep.fired": "Sleep timer: playback paused.",

  "mini.enter": "Mini mode",
  "mini.exit": "Back to the full window",
  "mini.pin": "Keep above other windows",
  "mini.unpin": "Stop keeping above other windows",
  "mini.windowFailed": "Could not resize the window.",
  "mini.autoHideOn": "Hide the controls until you hover",
  "mini.autoHideOff": "Always show the controls",

  "cinema.title": "Lyrics cinema",
  "cinema.open": "Lyrics cinema mode",
  "cinema.close": "Leave cinema mode",
  "cinema.fullscreen": "Fullscreen",
  "cinema.exitFullscreen": "Leave fullscreen",

  "keys.title": "Keyboard shortcuts",
  "keys.cinema": "Lyrics in cinema mode",
  "keys.mini": "Toggle mini mode",
  "keys.open": "Keyboard shortcuts",
  "keys.close": "Close shortcuts",
  "keys.toggle": "Play or pause",
  "keys.seekBack": "Back 5 seconds",
  "keys.seekForward": "Forward 5 seconds",
  "keys.previous": "Previous track",
  "keys.next": "Next track",
  "keys.volumeUp": "Volume up",
  "keys.volumeDown": "Volume down",
  "keys.mute": "Mute",
  "keys.like": "Like the current track",
  "keys.shuffle": "Shuffle",
  "keys.repeat": "Cycle repeat",
  "keys.speedDown": "Slower",
  "keys.speedUp": "Faster",
  "keys.queue": "Show or hide the queue",
  "keys.lyrics": "Show or hide the lyrics",
  "keys.search": "Go to search",
  "keys.back": "Back to the previous page",
  "keys.forward": "Forward to the next page",
  "keys.help": "Open this list",

  "lyrics.title": "Lyrics",
  "lyrics.close": "Close lyrics",
  "lyrics.empty": "Pick a track to see its lyrics.",
  "lyrics.synced": "Synced",
  "lyrics.plain": "Not synced",
  "lyrics.source": "Lyrics via LRCLIB (lrclib.net) — the artist, title and album are sent for the lookup.",

  "artist.topTracks": "{count} featured tracks",
  "artist.topTracksOne": "{count} featured track",
  "artist.empty": "No featured songs.",

  "downloads.title": "Downloads",
  "downloads.count": "{count} tracks · {size} on disk",
  "downloads.countOne": "{count} track · {size} on disk",
  "downloads.empty": "Nothing downloaded yet. Use the download button on a track to listen without the internet.",
  "downloads.remove": "Remove {title} from downloads",
  "downloads.removeFailed": "Could not remove {title}.",

  "cookie.title": "Connect the YouTube Music library",
  "cookie.intro":
    "Search and the catalogue already work. To see your playlists, likes and saved albums, the private YouTube Music API needs the browser Cookie — it does not accept the sign-in token.",
  "cookie.browserHeading": "Read straight from the browser",
  "cookie.browserHint":
    "Uses yt-dlp to read the cookies of a signed-in session. On Chrome/Edge, close the browser first — it locks the cookie database while open; Firefox reads directly.",
  "cookie.readFromBrowser": "Read from browser",
  "cookie.manual": "Or paste the cookie manually",
  "cookie.manualHint":
    "Copy the Cookie header from any request to music.youtube.com in a signed-in tab.",
  "cookie.save": "Save cookie",
  "cookie.connected": "Connected",
  "cookie.disconnect": "Disconnect",
  "cookie.footnote":
    "The value lives in the OS credential vault, never in localStorage. On Chrome/Edge, close the browser for the automatic read; Firefox works while open.",
  "cookie.read": "Cookies read from {browser} ({count}).",

  "signin.title": "Sign in to YTM Desktop",
  "signin.intro":
    "Connect your Google account to load playlists, likes and history. No password is typed into this app.",
  "signin.failed": "Could not sign in",
  "signin.continue": "Continue with Google",
  "signin.or": "or",
  "signin.demo": "Explore in demo mode",
  "signin.scope": "Requested scope:",
  "signin.storage": "The token lives in the OS credential vault, never in localStorage",
  "signin.awaiting": "Waiting for authorisation",
  "signin.confirm": "Confirm in the browser",
  "signin.confirmHint":
    "We opened Google in a tab. Type the code below to authorise this device.",
  "signin.deviceCode": "Device code",
  "signin.copy": "Copy",
  "signin.copied": "Copied",
  "signin.expires": "Expires in {time} · poll interval {interval}s",
  "signin.open": "Open {host}",
  "signin.cancel": "Cancel",
  "signin.granted": "Account connected",
  "signin.grantedHint": "Loading your library…",
  "signin.hero": "Your music, in an app that is yours.",
  "signin.heroIntro":
    "A native player built with Tauri 2, React 19 and Tailwind 4. The same YouTube Music library, without a browser tab.",
  "signin.feature1": "Library, playlists and likes loaded from your account",
  "signin.feature2": "Google sign-in with a device code — no password in the app",
  "signin.feature3": "Background playback with native system controls",
  "signin.footer": "~8 MB binary · no Electron · the system WebView2",
  "signin.simulated":
    "Browser preview: the device flow is simulated. In the Tauri app the same calls reach the Rust backend.",
  "auth.denied": "Authorisation refused for this account.",
  "auth.expired": "The code expired. Generate a new one to continue.",
  "auth.revokeTitle": "Signed out on this computer only",
  "auth.revokeFailed":
    "Google did not confirm the access was revoked. To be sure, remove YTM Desktop at {url}.",

  "app.loading": "Loading the player",
  "app.noAudio": "Real audio unavailable:",
  "app.noAudioBody":
    "yt-dlp was not found, so the transport is simulated (no sound). Install it with winget install yt-dlp.yt-dlp and reopen the app to play for real.",
  "app.playing": "Playing {title}, by {artist}",
  "app.dismiss": "Dismiss notice",
  "app.language": "Language",
  "app.region": "Catalogue region",
};

const DICTIONARIES: Record<Locale, Record<MessageKey, string>> = { pt, en };

const STORAGE_KEY = "ytm-desktop:locale";

export type I18nApi = {
  locale: Locale;
  /** Switches the language and applies it to the data layer before resolving. */
  setLocale: (locale: Locale) => Promise<void>;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
};

const I18nContext = createContext<I18nApi | null>(null);

function initialLocale(): Locale {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "pt" || stored === "en") return stored;
  } catch {
    // Private mode: fall through to the default.
  }
  return "pt";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => {
    const initial = initialLocale();
    // Applied during the first render, before any child mounts and fetches the
    // catalogue, so the very first payload already uses the right language.
    void setDataLocale(initial).catch(() => {});
    return initial;
  });

  const setLocale = useCallback(async (next: Locale) => {
    setLocaleState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Preferences are a nicety, never a failure.
    }
    // Resolves once the backend knows the language, so a caller can refresh the
    // catalogue afterwards and get it in the new language.
    await setDataLocale(next).catch(() => {});
  }, []);

  const api = useMemo<I18nApi>(() => {
    const dictionary = DICTIONARIES[locale];
    return {
      locale,
      setLocale,
      t: (key, vars) => {
        const template = dictionary[key] ?? key;
        if (!vars) return template;
        return template.replace(/\{(\w+)\}/g, (match, name: string) =>
          Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match,
        );
      },
    };
  }, [locale, setLocale]);

  return <I18nContext.Provider value={api}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nApi {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used inside <I18nProvider>");
  return value;
}

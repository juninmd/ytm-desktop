import { useEffect, useState } from "react";
import { CircleCheck, TriangleAlert } from "lucide-react";
import { CollectionView } from "./components/CollectionView";
import { ArtistView } from "./components/ArtistView";
import { DownloadsView } from "./components/DownloadsView";
import { HomeView } from "./components/HomeView";
import { LibraryView } from "./components/LibraryView";
import { ListeningView } from "./components/ListeningView";
import { MiniPlayer } from "./components/MiniPlayer";
import { LyricsCinema } from "./components/LyricsCinema";
import { LyricsPanel } from "./components/LyricsPanel";
import { PlayerBar } from "./components/PlayerBar";
import { QueuePanel } from "./components/QueuePanel";
import { ShortcutsDialog } from "./components/ShortcutsDialog";
import { TrackInfoDialog } from "./components/TrackInfoDialog";
import { SearchView } from "./components/SearchView";
import { Sidebar } from "./components/Sidebar";
import { SignInScreen } from "./components/SignInScreen";
import { TopBar } from "./components/TopBar";
import { Logo } from "./components/ui/Logo";
import { CatalogProvider, useCatalog } from "./hooks/useCatalog";
import { useAuth } from "./hooks/useAuth";
import { useListeningRecorder } from "./hooks/useListening";
import { PlayerProvider, usePlayer } from "./hooks/usePlayer";
import { useMiniMode } from "./hooks/useMiniMode";
import { NavigationProvider } from "./hooks/useNavigation";
import { useShortcuts } from "./hooks/useShortcuts";
import { I18nProvider, useI18n } from "./lib/i18n";
import { fetchRadio } from "./lib/music";
import type { Collection, Track, View } from "./types";

/** A placeholder for a collection the store has not indexed yet, keyed by id. */
function STUB_COLLECTION(
  id: string,
  kind: "album" | "playlist" | "artist",
): Collection {
  return {
    id,
    kind,
    format: kind === "album" ? "album" : kind === "artist" ? "artist" : "playlist",
    title: "",
    subtitle: "",
    trackIds: [],
  };
}

export default function App() {
  return (
    <I18nProvider>
      <PlayerProvider>
        <Shell />
      </PlayerProvider>
    </I18nProvider>
  );
}

function Shell() {
  const auth = useAuth();
  const { t } = useI18n();

  if (auth.status === "restoring") {
    return (
      <div className="grid h-full place-items-center">
        <Logo className="size-10 animate-pulse" />
        <span className="sr-only">{t("app.loading")}</span>
      </div>
    );
  }

  if (!auth.session) return <SignInScreen auth={auth} />;

  return (
    <CatalogProvider>
      <Workspace session={auth.session} onSignOut={() => void auth.leave()} />
    </CatalogProvider>
  );
}

function Workspace({
  session,
  onSignOut,
}: {
  session: NonNullable<ReturnType<typeof useAuth>["session"]>;
  onSignOut: () => void;
}) {
  const player = usePlayer();
  const { getCollection, likedTrackIds } = useCatalog();
  const { t } = useI18n();
  const { syncLiked, notice, dismissNotice } = player;
  const [view, setView] = useState<View>({ kind: "home" });
  const [history, setHistory] = useState<View[]>([]);
  const [query, setQuery] = useState("");
  const [queueOpen, setQueueOpen] = useState(false);
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [cinemaOpen, setCinemaOpen] = useState(false);
  const [infoTrack, setInfoTrack] = useState<Track | null>(null);

  // The queue and the lyrics share the same slot, so each closes the other.
  const toggleQueue = () => {
    setQueueOpen((open) => !open);
    setLyricsOpen(false);
  };
  const toggleLyrics = () => {
    setLyricsOpen((open) => !open);
    setQueueOpen(false);
  };
  const miniMode = useMiniMode(() => player.notify(t("mini.windowFailed")));
  useShortcuts({
    // In mini mode `q` opens the strip's own list, not the workspace panel.
    toggleQueue: () => (miniMode.mini ? void miniMode.toggleQueue() : toggleQueue()),
    toggleCinema: () => setCinemaOpen((open) => !open),
    toggleLyrics,
    toggleHelp: () => setHelpOpen((open) => !open),
    toggleMini: () => void miniMode.toggle(),
  });

  const navigate = (next: View) => {
    setHistory((stack) => [...stack, view]);
    setView(next);
    setQuery("");
  };

  const openCollection = (collection: Collection) =>
    navigate(
      collection.kind === "album"
        ? { kind: "album", id: collection.id }
        : collection.kind === "artist"
          ? { kind: "artist", id: collection.id }
          : { kind: "playlist", id: collection.id },
    );

  const goBack = () => {
    const previous = history[history.length - 1];
    setHistory((stack) => stack.slice(0, -1));
    setView(previous ?? { kind: "home" });
    setQuery("");
  };

  // Seed the local hearts from the account's liked songs once the library loads.
  useEffect(() => {
    syncLiked(likedTrackIds);
  }, [likedTrackIds, syncLiked]);

  useListeningRecorder();

  // When the queue runs out with autoplay on, continue with the track's radio —
  // the behaviour people expect from YouTube Music.
  useEffect(() => {
    if (!player.state.needsRadio) return;
    const seed = player.current?.id;
    if (!seed) return;
    let cancelled = false;
    void fetchRadio(seed)
      .then((tracks) => {
        if (!cancelled) player.appendRadio(tracks ?? []);
      })
      .catch(() => {
        // No radio available: clear the flag so the player just stops.
        if (!cancelled) player.appendRadio([]);
      });
    return () => {
      cancelled = true;
    };
  }, [player.state.needsRadio, player.current?.id, player.appendRadio]);

  const collection =
    view.kind === "album" || view.kind === "playlist" ? getCollection(view.id) : undefined;

  let content;
  if (query.trim().length > 0) {
    content = <SearchView query={query} onOpen={openCollection} />;
  } else if (view.kind === "library") {
    content = <LibraryView onOpen={openCollection} />;
  } else if (view.kind === "listening") {
    content = <ListeningView />;
  } else if (view.kind === "downloads") {
    content = <DownloadsView />;
  } else if (view.kind === "artist") {
    content = <ArtistView id={view.id} onOpen={openCollection} />;
  } else if (collection) {
    content = <CollectionView collection={collection} onOpen={openCollection} />;
  } else if (view.kind === "album" || view.kind === "playlist") {
    // A just-opened collection that the store has not indexed yet. The view
    // resolves it from the id itself.
    content = <CollectionView collection={STUB_COLLECTION(view.id, view.kind)} onOpen={openCollection} />;
  } else {
    content = <HomeView onOpen={openCollection} />;
  }

  // Mini mode swaps the whole workspace for the compact strip; playback, the
  // radio effect and the shortcuts above keep running underneath.
  if (miniMode.mini) {
    return (
      <MiniPlayer
        pinned={miniMode.pinned}
        onTogglePin={miniMode.togglePin}
        queueOpen={miniMode.queueOpen}
        onToggleQueue={() => void miniMode.toggleQueue()}
        autoHide={miniMode.autoHide}
        onToggleAutoHide={miniMode.toggleAutoHide}
        onExit={() => void miniMode.toggle()}
      />
    );
  }

  const navigation = {
    openAlbum: (id: string) => navigate({ kind: "album", id }),
    searchFor: (text: string) => setQuery(text),
    showInfo: (track: Track) => setInfoTrack(track),
  };

  return (
    <NavigationProvider value={navigation}>
      <div className="flex h-full flex-col">
        <div className="flex min-h-0 flex-1 gap-2 p-2">
          <Sidebar view={view} onNavigate={navigate} session={session} onSignOut={onSignOut} />

          <main className="rounded-panel flex min-w-0 flex-1 flex-col overflow-hidden bg-panel">
            <TopBar
              query={query}
              onQueryChange={setQuery}
              onBack={goBack}
              queueOpen={queueOpen}
              onToggleQueue={toggleQueue}
              onOpenShortcuts={() => setHelpOpen(true)}
            onOpenMini={() => void miniMode.toggle()}
            />
            {player.resolverAvailable === false && (
              <div className="flex items-start gap-2.5 border-b border-line bg-accent/8 px-4 py-2.5 text-xs">
                <TriangleAlert className="mt-px size-4 shrink-0 text-accent" />
                <p className="text-fg/85">
                  <span className="font-medium">{t("app.noAudio")}</span> {t("app.noAudioBody")}
                </p>
              </div>
            )}
            <div className="scroll-area min-h-0 flex-1 overflow-y-auto">{content}</div>
          </main>

          {queueOpen && <QueuePanel onClose={() => setQueueOpen(false)} />}
          {lyricsOpen && <LyricsPanel onClose={() => setLyricsOpen(false)} onCinema={() => setCinemaOpen(true)} />}
        </div>

        <PlayerBar
          queueOpen={queueOpen}
          onToggleQueue={toggleQueue}
          lyricsOpen={lyricsOpen}
          onToggleLyrics={toggleLyrics}
        />

        <div className="sr-only" aria-live="polite">
          {player.current
            ? t("app.playing", { title: player.current.title, artist: player.current.artist })
            : ""}
        </div>

        {cinemaOpen && <LyricsCinema onClose={() => setCinemaOpen(false)} />}
        {helpOpen && <ShortcutsDialog onClose={() => setHelpOpen(false)} />}
        {infoTrack && <TrackInfoDialog track={infoTrack} onClose={() => setInfoTrack(null)} />}

        {notice && (
          <div className="pointer-events-none fixed inset-x-0 bottom-[104px] z-50 flex justify-center px-4">
            <div className="pointer-events-auto flex items-center gap-3 rounded-full border border-line bg-raised px-4 py-2 text-xs text-fg shadow-[0_10px_30px_rgb(0_0_0/0.5)]">
              {player.noticeTone === "info" ? (
                <CircleCheck className="size-3.5 shrink-0 text-accent" />
              ) : (
                <TriangleAlert className="size-3.5 shrink-0 text-accent" />
              )}
              {notice}
              <button
                type="button"
                onClick={dismissNotice}
                aria-label={t("app.dismiss")}
                className="text-subtle transition-colors hover:text-fg"
              >
                ✕
              </button>
            </div>
          </div>
        )}
      </div>
    </NavigationProvider>
  );
}

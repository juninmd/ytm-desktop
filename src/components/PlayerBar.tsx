import type { ReactNode } from "react";
import {
  Heart,
  ListMusic,
  Mic2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useNavigation } from "../hooks/useNavigation";
import { Cover } from "./Cover";
import { PlaybackOptions } from "./PlaybackOptions";
import { Badge, Button } from "@juninmd/sonido";
import { IconButton } from "./ui/IconButton";
import { Slider } from "./ui/Slider";
import { usePlayer, type PlaybackEngine } from "../hooks/usePlayer";
import { cn } from "../lib/cn";
import { formatTime } from "../lib/format";
import { useI18n, type MessageKey } from "../lib/i18n";

const ENGINE_LABEL: Record<PlaybackEngine, { label: MessageKey; title: MessageKey }> = {
  audio: { label: "player.engineReal", title: "player.engineRealTitle" },
  loading: { label: "player.engineLoading", title: "player.engineLoadingTitle" },
  failed: { label: "player.engineFailed", title: "player.engineFailedTitle" },
  sim: { label: "player.engineSim", title: "player.engineSimTitle" },
};

type Props = {
  queueOpen: boolean;
  onToggleQueue: () => void;
  lyricsOpen: boolean;
  onToggleLyrics: () => void;
};

export function PlayerBar({ queueOpen, onToggleQueue, lyricsOpen, onToggleLyrics }: Props) {
  const {
    state,
    current,
    engine,
    buffering,
    toggle,
    next,
    previous,
    seek,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    isLiked,
    toggleLike,
  } = usePlayer();
  const { t } = useI18n();
  const navigation = useNavigation();

  const liked = current ? isLiked(current.id) : false;
  const VolumeIcon = state.muted || state.volume === 0 ? VolumeX : state.volume < 0.5 ? Volume1 : Volume2;

  return (
    // The side columns keep a floor, so a narrow window shortens the seek rail
    // instead of crushing the track title and the volume.
    <footer className="grid h-[86px] shrink-0 grid-cols-[minmax(200px,1fr)_minmax(260px,2fr)_minmax(max-content,1fr)] items-center gap-4 px-4">
      <div className="flex min-w-0 items-center gap-3">
        {current ? (
          <>
            <Cover
              seed={current.albumId || current.album}
              title={current.album}
              src={current.thumbnail}
              className="size-14 rounded-md"
            />
            <div className="min-w-0">
              {navigation && current.albumId ? (
                <TextLink
                  title={t("nav.open", { title: current.album })}
                  onClick={() => navigation.openAlbum(current.albumId)}
                  className="text-sm font-medium"
                >
                  {current.title}
                </TextLink>
              ) : (
                <p className="truncate text-sm font-medium">{current.title}</p>
              )}
              {navigation && current.artist ? (
                <TextLink
                  title={t("player.openArtist", { artist: current.artist })}
                  onClick={() => navigation.searchFor(current.artist)}
                  className="text-xs text-muted hover:text-fg"
                >
                  {current.artist}
                </TextLink>
              ) : (
                <p className="truncate text-xs text-muted">{current.artist}</p>
              )}
            </div>
            {/* Simulated sound is always labelled; "real" only shows with room to spare. */}
            <span className={cn("hidden shrink-0", engine === "audio" ? "min-[1400px]:flex" : "xl:flex")}>
              <Badge
                tone={engine === "audio" ? "accent" : "neutral"}
                dot
                className="app-engine"
                title={t(ENGINE_LABEL[engine].title)}
              >
                {t(ENGINE_LABEL[engine].label)}
              </Badge>
            </span>
            <IconButton
              label={liked ? t("player.unlike") : t("player.like")}
              hint="L"
              onClick={() => toggleLike(current.id)}
              className={cn("ml-1", liked && "app-icon--accent")}
            >
              <Heart className={cn("size-4", liked && "fill-accent")} />
            </IconButton>
          </>
        ) : (
          <>
            <span className="size-14 shrink-0 rounded-md border border-line bg-raised" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-muted">{t("player.nothing")}</p>
              <p className="truncate text-xs text-subtle">{t("player.nothingHint")}</p>
            </div>
          </>
        )}
      </div>

      <div className="mx-auto flex w-full max-w-[640px] min-w-0 flex-col items-center gap-1.5">
        <div className="flex items-center gap-3">
          <IconButton label={t("player.shuffle")} hint="S" active={state.shuffle} onClick={toggleShuffle}>
            <Shuffle className="size-4" />
          </IconButton>
          <IconButton label={t("player.previous")} hint="P" onClick={previous} disabled={!current}>
            <SkipBack className="size-5 fill-current" />
          </IconButton>
          <Button
            type="button"
            variant="secondary"
            size="icon"
            onClick={toggle}
            disabled={!current}
            aria-label={state.isPlaying ? t("player.pause") : t("player.play")}
            aria-busy={buffering || undefined}
            className={cn("app-play", buffering && "buffering")}
          >
            {state.isPlaying ? (
              <Pause className="size-4 fill-current" />
            ) : (
              <Play className="size-4 translate-x-px fill-current" />
            )}
          </Button>
          <IconButton label={t("player.next")} hint="N" onClick={next} disabled={!current}>
            <SkipForward className="size-5 fill-current" />
          </IconButton>
          <IconButton
            label={state.repeat === "one" ? t("player.repeatOne") : state.repeat === "all" ? t("player.repeatAll") : t("player.repeatOff")}
            hint="R"
            active={state.repeat !== "off"}
            onClick={cycleRepeat}
          >
            {state.repeat === "one" ? <Repeat1 className="size-4" /> : <Repeat className="size-4" />}
          </IconButton>
        </div>

        <div className="flex w-full items-center gap-2">
          <span className="w-10 text-right text-[11px] text-subtle tabular-nums">
            {formatTime(state.position)}
          </span>
          <Slider
            label={t("player.position")}
            valueText={`${formatTime(state.position)} / ${formatTime(current?.duration ?? 0)}`}
            value={state.position}
            max={current && current.duration > 0 ? current.duration : 1}
            onChange={seek}
            disabled={!current}
          />
          <span className="w-10 text-[11px] text-subtle tabular-nums">
            {formatTime(current?.duration ?? 0)}
          </span>
        </div>
      </div>

      <div className="flex items-center justify-end gap-1">
        <PlaybackOptions />
        <IconButton
          label={lyricsOpen ? t("player.hideLyrics") : t("player.showLyrics")}
          hint="Y"
          active={lyricsOpen}
          onClick={onToggleLyrics}
          disabled={!current}
        >
          <Mic2 className="size-4" />
        </IconButton>
        <IconButton
          label={queueOpen ? t("player.hideQueue") : t("player.showQueue")}
          hint="Q"
          active={queueOpen}
          onClick={onToggleQueue}
        >
          <ListMusic className="size-4" />
        </IconButton>
        <IconButton label={state.muted ? t("player.unmute") : t("player.mute")} hint="M" onClick={toggleMute}>
          <VolumeIcon className="size-4" />
        </IconButton>
        <div
          className="flex w-[110px] shrink-0 max-[1100px]:w-[72px]"
          onWheel={(event) => {
            // Scroll over the volume to nudge it, like a hardware knob.
            const step = event.deltaY < 0 ? 0.05 : -0.05;
            setVolume(Math.min(1, Math.max(0, state.volume + step)));
          }}
        >
          <Slider
            label={t("player.volume")}
            value={state.muted ? 0 : state.volume}
            max={1}
            onChange={setVolume}
          />
        </div>
      </div>
    </footer>
  );
}

/** Text that leads somewhere: plain until hovered, so the bar stays quiet. */
function TextLink({
  title,
  onClick,
  className,
  children,
}: {
  title: string;
  onClick: () => void;
  className: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={cn("block max-w-full cursor-pointer truncate text-left hover:underline", className)}
    >
      {children}
    </button>
  );
}

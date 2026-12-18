import { useState } from "react";
import { Check, CircleArrowDown, Clock, Disc3, Download, Ellipsis, Heart, Info, ListEnd, ListStart, Play, UserRound } from "lucide-react";
import { Spinner } from "@juninmd/sonido";
import { Cover } from "./Cover";
import { Eq } from "./ui/Eq";
import { IconButton } from "./ui/IconButton";
import { anchorFromElement, anchorFromEvent, type MenuAnchor } from "./ui/Menu";
import { useMenu } from "./ui/useMenu";
import { useNavigation } from "../hooks/useNavigation";
import { usePlayer } from "../hooks/usePlayer";
import { useCatalog } from "../hooks/useCatalog";
import { cn } from "../lib/cn";
import { formatTime } from "../lib/format";
import { useI18n } from "../lib/i18n";
import type { Track } from "../types";

const ROW = {
  "with-album":
    "grid grid-cols-[24px_minmax(0,1fr)_144px] items-center gap-4 xl:grid-cols-[24px_minmax(0,4fr)_minmax(0,3fr)_88px_144px]",
  "no-album":
    "grid grid-cols-[24px_minmax(0,1fr)_144px] items-center gap-4 xl:grid-cols-[24px_minmax(0,4fr)_88px_144px]",
} as const;

type Props = {
  tracks: Track[];
  showPosition?: boolean;
  /** Hidden when every row belongs to the same release. */
  showAlbum?: boolean;
  /** Rendered under the table when the collection is empty. */
  emptyLabel?: string;
};

export function TrackTable({
  tracks,
  showPosition = true,
  showAlbum = true,
  emptyLabel,
}: Props) {
  const { play, current, isLiked, toggleLike, state, notify, enqueue } = usePlayer();
  const { download, isDownloaded } = useCatalog();
  const { t } = useI18n();
  const [busy, setBusy] = useState<string[]>([]);
  const menu = useMenu();
  const navigation = useNavigation();
  const row = showAlbum ? ROW["with-album"] : ROW["no-album"];

  const save = (track: Track) => {
    if (busy.includes(track.id)) return; // a double click must not spawn twice
    setBusy((current) => [...current, track.id]);
    void download({
      id: track.id,
      title: track.title,
      artist: track.artist,
      album: track.album,
      duration: track.duration,
    })
      .catch(() => notify(t("track.downloadFailed", { title: track.title })))
      .finally(() => setBusy((current) => current.filter((id) => id !== track.id)));
  };

  const openMenu = (track: Track, index: number, anchor: MenuAnchor, owner = false) => {
    const liked = isLiked(track.id);
    (owner ? menu.toggle : menu.show)(
      t("track.more", { title: track.title }),
      [
        { id: "play", label: t("menu.play"), icon: <Play className="size-4" />, onSelect: () => play(tracks, index) },
        { id: "next", label: t("menu.playNext"), icon: <ListStart className="size-4" />, onSelect: () => enqueue([track], "next") },
        { id: "last", label: t("menu.addToQueue"), icon: <ListEnd className="size-4" />, onSelect: () => enqueue([track], "last") },
        { id: "divider", separator: true },
        ...(navigation && track.albumId
          ? [{ id: "album", label: t("menu.goAlbum"), icon: <Disc3 className="size-4" />, onSelect: () => navigation.openAlbum(track.albumId) }]
          : []),
        ...(navigation && track.artist
          ? [{ id: "artist", label: t("menu.goArtist"), icon: <UserRound className="size-4" />, onSelect: () => navigation.searchFor(track.artist) }]
          : []),
        {
          id: "like",
          label: liked ? t("player.unlike") : t("player.like"),
          icon: <Heart className={cn("size-4", liked && "fill-accent text-accent")} />,
          onSelect: () => toggleLike(track.id),
        },
        {
          id: "details",
          label: t("menu.details"),
          icon: <Info className="size-4" />,
          disabled: !navigation,
          onSelect: () => navigation?.showInfo(track),
        },
        {
          id: "download",
          label: t("menu.download"),
          icon: <Download className="size-4" />,
          disabled: isDownloaded(track.id) || busy.includes(track.id),
          onSelect: () => save(track),
        },
      ],
      anchor,
    );
  };

  if (tracks.length === 0) {
    return <p className="px-4 py-10 text-center text-sm text-muted">{emptyLabel ?? t("track.empty")}</p>;
  }

  return (
    <div role="table" aria-label={t("track.table")}>
      {menu.node}
      <div role="row" className={cn(row, "border-b border-line px-4 pb-2 text-xs text-subtle")}>
        <span role="columnheader" className="text-right">
          {t("track.index")}
        </span>
        <span role="columnheader">{t("track.title")}</span>
        {showAlbum && (
          <span role="columnheader" className="hidden xl:block">
            {t("track.album")}
          </span>
        )}
        <span role="columnheader" className="hidden xl:block">
          {t("track.plays")}
        </span>
        <span role="columnheader" className="flex justify-end">
          <Clock className="size-4" aria-label={t("track.duration")} />
        </span>
      </div>

      <div role="rowgroup" className="pt-2">
        {tracks.map((track, index) => {
          const playing = current?.id === track.id;
          const liked = isLiked(track.id);
          const saved = isDownloaded(track.id);
          return (
            <div
              key={`${track.id}-${index}`}
              role="row"
              onDoubleClick={() => play(tracks, index)}
              onContextMenu={(event) => {
                event.preventDefault();
                openMenu(track, index, anchorFromEvent(event));
              }}
              className={cn(
                "group rounded-md px-4 py-2 transition-colors hover:bg-white/6",
                playing && "bg-white/6",
                row,
              )}
            >
              <span role="cell" className="flex justify-end">
                <button
                  type="button"
                  onClick={() => play(tracks, index)}
                  aria-label={t("track.play", { title: track.title })}
                  className="grid size-5 place-items-center text-sm text-subtle tabular-nums"
                >
                  {playing && state.isPlaying ? (
                    <Eq />
                  ) : (
                    <>
                      <span className="group-hover:hidden">{showPosition ? index + 1 : ""}</span>
                      <Play className="hidden size-4 fill-fg text-fg group-hover:block" />
                    </>
                  )}
                </button>
              </span>

              <span role="cell" className="flex min-w-0 items-center gap-3">
                <Cover
                  seed={track.albumId || track.album}
                  title={track.album}
                  src={track.thumbnail}
                  className="size-10"
                />
                <button
                  type="button"
                  onClick={() => play(tracks, index)}
                  className="min-w-0 text-left text-sm"
                >
                  <span className={cn("block truncate font-medium", playing && "text-accent")}>
                    {track.title}
                  </span>
                  <span className="flex items-center gap-1 text-xs text-muted">
                    {saved && (
                      <CircleArrowDown
                        className="size-3 shrink-0 fill-accent/20 text-accent"
                        aria-label={t("track.offlineBadge")}
                      />
                    )}
                    <span className="truncate">{track.artist}</span>
                  </span>
                </button>
              </span>

              {showAlbum && (
                <span role="cell" className="hidden truncate text-xs text-muted xl:block">
                  {track.album}
                </span>
              )}

              <span role="cell" className="hidden text-xs text-muted tabular-nums xl:block">
                {track.plays}
              </span>

              <span role="cell" className="flex items-center justify-end gap-1">
                <IconButton
                  label={t("track.more", { title: track.title })}
                  aria-haspopup="menu"
                  onClick={(event) => openMenu(track, index, anchorFromElement(event.currentTarget, "down", "end"), true)}
                  className="opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                >
                  <Ellipsis className="size-4" />
                </IconButton>
                <IconButton
                  label={
                    saved
                      ? t("track.downloaded", { title: track.title })
                      : t("track.download", { title: track.title })
                  }
                  onClick={() => save(track)}
                  disabled={saved || busy.includes(track.id)}
                  className={cn("opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100", saved && "opacity-100")}
                >
                  {busy.includes(track.id) ? (
                    <Spinner size={16} />
                  ) : saved ? (
                    <Check className="size-4 text-accent" />
                  ) : (
                    <Download className="size-4" />
                  )}
                </IconButton>
                <IconButton
                  label={
                    liked
                      ? t("track.unlike", { title: track.title })
                      : t("track.like", { title: track.title })
                  }
                  onClick={() => toggleLike(track.id)}
                  className={cn(
                    "opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100",
                    liked && "opacity-100",
                  )}
                >
                  <Heart className={cn("size-4", liked && "fill-accent text-accent")} />
                </IconButton>
                <span className="w-10 text-right text-xs text-muted tabular-nums">
                  {track.duration > 0 ? formatTime(track.duration) : "--:--"}
                </span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
